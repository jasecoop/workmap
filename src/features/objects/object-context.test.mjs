import test from "node:test";
import assert from "node:assert/strict";
import { openObjectContext, objectContextBackground, closeObjectContext, openObjectPage, isObjectLocation } from "./object-context.ts";

test("object context has one history entry, preserves the process route, and supports Back/Forward", (t) => {
  const oldWindow = globalThis.window, oldEvent = globalThis.PopStateEvent;
  const background = "/processes/process.brief?via=process.campaign";
  const entries = [{ hash: `#${background}`, state: { unrelated: true } }];
  let index = 0, notifications = 0;
  const location = { get hash() { return entries[index].hash; }, get href() { return `http://localhost/${entries[index].hash}`; } };
  globalThis.PopStateEvent = class { constructor(type) { this.type = type; } };
  globalThis.window = { location, dispatchEvent() { notifications++; }, history: {
    get state() { return entries[index].state; },
    pushState(state, _, href) { entries.splice(index + 1); entries.push({ state, hash: href }); index++; },
    replaceState(state, _, href) { entries[index] = { state, hash: href.slice(href.indexOf("#")) }; },
    back() { index = Math.max(0, index - 1); },
    forward() { index = Math.min(entries.length - 1, index + 1); },
  } };
  t.after(() => { globalThis.window = oldWindow; globalThis.PopStateEvent = oldEvent; });
  assert.equal(openObjectContext("#/business-map/objects/brief/overview"), true);
  assert.equal(objectContextBackground(), background);
  assert.equal(entries.length, 2);
  assert.equal(window.history.state.unrelated, true);
  assert.equal(openObjectContext("#/business-map/objects/brief/properties?property=status"), true);
  assert.equal(entries.length, 2, "object tabs replace the overlay entry");
  closeObjectContext();
  assert.equal(location.hash, `#${background}`);
  assert.equal(objectContextBackground(), "");
  window.history.forward();
  assert.equal(objectContextBackground(), background);
  openObjectPage();
  assert.equal(location.hash, "#/business-map/objects/brief/properties?property=status");
  assert.equal(objectContextBackground(), "");
  assert.equal(window.history.state.unrelated, true);
  assert.equal(openObjectContext("#/business-map/objects/brief/overview"), false, "standalone object browsing stays standalone");
  assert.ok(notifications >= 3);
});

test("context URLs accept object sections and property selection, not arbitrary destinations", () => {
  assert.equal(isObjectLocation("/business-map/objects/brief/properties?property=status"), true);
  assert.equal(isObjectLocation("/business-map/objects/brief/overview"), true);
  assert.equal(isObjectLocation("/business-map/objects"), false);
  assert.equal(isObjectLocation("/processes/process.brief"), false);
  assert.equal(isObjectLocation("https://example.com"), false);
});
