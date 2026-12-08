import test from "node:test";
import assert from "node:assert/strict";
import {
  isRemovalFor,
  isUnmuteRequestFor,
  moderationMuteFor,
  participantIdentityFrom,
  resolveModerationTarget,
} from "../lib/classroomVideoModeration.mjs";

const fromTeacher = { userId: 3, role: "teacher" };
const fromLearner = { userId: 8, role: "learner" };

test("unmute invitations require a stamped teacher/admin and the right recipient", () => {
  const me = { localUserId: 7, isTeacher: false };
  const event = { type: "MODERATION_UNMUTE_REQUEST", targetUserId: 7, _from: fromTeacher };
  assert.equal(isUnmuteRequestFor(event, me), true);
  assert.equal(isUnmuteRequestFor({ ...event, targetUserId: "7" }, me), true);
  assert.equal(isUnmuteRequestFor({ ...event, targetUserId: "all" }, me), true);
  assert.equal(isUnmuteRequestFor({ ...event, _from: { userId: 2, role: "admin" } }, me), true);
  assert.equal(isUnmuteRequestFor({ ...event, targetUserId: 8 }, me), false);
  assert.equal(isUnmuteRequestFor({ ...event, _from: fromLearner }, me), false);
  assert.equal(isUnmuteRequestFor({ ...event, _from: undefined }, me), false);
  assert.equal(isUnmuteRequestFor(event, { ...me, isTeacher: true }), false);
  assert.equal(isUnmuteRequestFor({ ...event, type: "MODERATION_MUTE" }, me), false);
});

test("learner mutes itself only for a server-stamped teacher request aimed at it", () => {
  const me = { localUserId: 7, isTeacher: false };
  assert.equal(moderationMuteFor({ type: "MODERATION_MUTE", media: "audio", targetUserId: "all", _from: fromTeacher }, me), "audio");
  assert.equal(moderationMuteFor({ type: "MODERATION_MUTE", media: "video", targetUserId: 7, _from: fromTeacher }, me), "video");
  assert.equal(moderationMuteFor({ type: "MODERATION_MUTE", media: "audio", targetUserId: 9, _from: fromTeacher }, me), null);
  assert.equal(moderationMuteFor({ type: "MODERATION_MUTE", media: "audio", targetUserId: "all", _from: fromLearner }, me), null);
  assert.equal(moderationMuteFor({ type: "MODERATION_MUTE", media: "audio", targetUserId: "all" }, me), null);
  assert.equal(moderationMuteFor({ type: "MODERATION_MUTE", media: "audio", targetUserId: "all", _from: fromTeacher }, { localUserId: 3, isTeacher: true }), null);
});

test("removal applies only to the targeted learner from a teacher", () => {
  const me = { localUserId: 7, isTeacher: false };
  assert.equal(isRemovalFor({ type: "MODERATION_REMOVE", targetUserId: 7, _from: fromTeacher }, me), true);
  assert.equal(isRemovalFor({ type: "MODERATION_REMOVE", targetUserId: 9, _from: fromTeacher }, me), false);
  assert.equal(isRemovalFor({ type: "MODERATION_REMOVE", targetUserId: 7, _from: fromLearner }, me), false);
});

test("identity is accepted only when it matches the server stamp", () => {
  assert.deepEqual(
    participantIdentityFrom({ type: "VIDEO_PARTICIPANT", participantId: "ab12", userId: 8, _from: fromLearner }),
    { participantId: "ab12", userId: 8 }
  );
  assert.equal(participantIdentityFrom({ type: "VIDEO_PARTICIPANT", participantId: "ab12", userId: 3, _from: fromLearner }), null);
  assert.equal(participantIdentityFrom({ type: "VIDEO_PARTICIPANT", participantId: "ab12", userId: 8 }), null);
});

test("target resolution prefers the authenticated mapping", () => {
  const identities = new Map([["ab12", 8]]);
  assert.equal(resolveModerationTarget({ participantId: "ab12", learnerUserId: 5, identities }), 8);
  assert.equal(resolveModerationTarget({ participantId: "zz", learnerUserId: 5, identities }), 5);
  assert.equal(resolveModerationTarget({ participantId: "zz", learnerUserId: null, identities }), null);
});

test("leftover tiles: an older tile of the same person is removed", async () => {
  const { leftoverParticipantIds } = await import("../lib/classroomVideoModeration.mjs");
  const identities = new Map([["old1", 10], ["other", 11]]);
  const participants = [{ id: "old1", displayName: "Belal" }, { id: "new1", displayName: "Belal" }, { id: "other", displayName: "Sara" }];
  assert.deepEqual(
    leftoverParticipantIds({ identity: { participantId: "new1", userId: 10 }, identities, participants, ownParticipantId: "teacher" }),
    ["old1"]
  );
});

test("leftover tiles: a claimed tile is trusted only if it is theirs or unknown with the same name", async () => {
  const { leftoverParticipantIds } = await import("../lib/classroomVideoModeration.mjs");
  const participants = [
    { id: "ghost", displayName: "Belal Helmy" },
    { id: "new1", displayName: "Belal Helmy" },
    { id: "sara", displayName: "Sara" },
    { id: "stranger", displayName: "Someone Else" },
  ];
  const identities = new Map([["sara", 11]]);
  const identity = { participantId: "new1", userId: 10 };
  // Unknown to the teacher and the same name: removed.
  assert.deepEqual(leftoverParticipantIds({ identity, replaces: "ghost", identities, participants, ownParticipantId: "t" }), ["ghost"]);
  // Known to belong to another learner: never removed.
  assert.deepEqual(leftoverParticipantIds({ identity, replaces: "sara", identities, participants, ownParticipantId: "t" }), []);
  // Unknown with a different name: never removed.
  assert.deepEqual(leftoverParticipantIds({ identity, replaces: "stranger", identities, participants, ownParticipantId: "t" }), []);
  // The teacher's own tile: never removed.
  assert.deepEqual(leftoverParticipantIds({ identity, replaces: "t", identities, participants: [...participants, { id: "t", displayName: "Belal Helmy" }], ownParticipantId: "t" }), []);
  // Already gone from the call: nothing to do.
  assert.deepEqual(leftoverParticipantIds({ identity, replaces: "gone", identities, participants, ownParticipantId: "t" }), []);
});

test("a closing page can only take away its own tile", async () => {
  const { leavingParticipantId } = await import("../lib/classroomVideoModeration.mjs");
  const identities = new Map([["tile7", 7], ["tile8", 8]]);
  const leaving = (participantId, userId) => leavingParticipantId({ type: "VIDEO_LEAVING", participantId, _from: { userId } }, identities);
  assert.equal(leaving("tile7", 7), "tile7");
  assert.equal(leaving("tile8", 7), null);
  assert.equal(leaving("unknown", 7), null);
  assert.equal(leavingParticipantId({ type: "VIDEO_LEAVING", participantId: "tile7" }, identities), null);
});
