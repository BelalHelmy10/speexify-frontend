// Never mutate a cached library shared by staff and learners.
// Coach guides of Speexify's own courses: staff only.
const COACH_GUIDES = new Set(["resource-speexify-journey-a0-01-coach-guide", "resource-speexify-ascend-a0-01-coach-guide"]);
const GUIDED_TRACKS = new Set(["track-speexify-journey", "track-speexify-ascend"]);
export const visibleInClass = (resource) => !COACH_GUIDES.has(resource._id);

export function withoutJourneyGuide(tracks) {
  return tracks.map((track) => !GUIDED_TRACKS.has(track._id) ? track : {
    ...track,
    levels: track.levels.map((level) => ({
      ...level,
      subLevels: level.subLevels.map((sub) => ({
        ...sub,
        units: sub.units.map((unit) => ({
          ...unit, resources: unit.resources.filter(visibleInClass),
        })),
      })),
    })),
  });
}
