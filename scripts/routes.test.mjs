import test from "node:test";
import assert from "node:assert/strict";
import {
  APP_ROUTES,
  getPrimaryConversionHref,
  getStarterSessionHref,
} from "../lib/routes.js";

test("adult conversion CTAs open the trial booking page, which also creates the account", () => {
  assert.equal(getPrimaryConversionHref("en"), "/trial-booking");
  assert.equal(getPrimaryConversionHref("ar"), "/ar/trial-booking");
});

test("a package viewed beforehand does not change where booking starts", () => {
  assert.equal(getPrimaryConversionHref("en", { planId: "1on1-12" }), "/trial-booking");
});

test("audience-specific free-session links book the same way", () => {
  assert.equal(getStarterSessionHref("en"), "/trial-booking");
  assert.equal(getStarterSessionHref("ar"), "/ar/trial-booking");
});

test("the old free session request form keeps its address", () => {
  assert.equal(APP_ROUTES.starterSession, "/book-free-session");
});
