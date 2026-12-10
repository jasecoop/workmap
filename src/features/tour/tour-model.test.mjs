import test from "node:test";
import assert from "node:assert/strict";
import {
  padRect,
  placeCard,
  stepBody,
  tourSteps,
  unionRect,
} from "./tour-model.ts";

const view = { width: 1440, height: 900 };
const card = { width: 360, height: 180 };

test("the tour has five steps, opening and closing on the map", () => {
  assert.deepEqual(
    tourSteps.map((s) => s.id),
    ["welcome", "processes", "resources", "ai", "keep-up-to-date"],
  );
  assert.equal(tourSteps[0].target, undefined);
  assert.equal(tourSteps.at(-1).target, '[data-tour="new-workflow"]');
});

test("the welcome names the company", () => {
  assert.match(stepBody(tourSteps[0], "Crumb & Co"), /how Crumb & Co works/);
  assert.match(stepBody(tourSteps[0], ""), /how your business works/);
});

test("unionRect joins areas and ignores hidden ones", () => {
  assert.deepEqual(
    unionRect([
      { top: 130, left: 10, width: 230, height: 120 },
      { top: 270, left: 10, width: 230, height: 130 },
      { top: 0, left: 0, width: 0, height: 0 },
    ]),
    { top: 130, left: 10, width: 230, height: 270 },
  );
  assert.equal(unionRect([{ top: 5, left: 5, width: 0, height: 0 }]), null);
  assert.deepEqual(padRect({ top: 10, left: 10, width: 10, height: 10 }, 4), {
    top: 6,
    left: 6,
    width: 18,
    height: 18,
  });
});

test("the card sits to the right of the sidebar, pointing at it", () => {
  const p = placeCard({ top: 128, left: 8, width: 240, height: 272 }, card, view);
  assert.equal(p.side, "right");
  assert.equal(p.left, 8 + 240 + 18);
  assert.equal(p.top, 128);
  assert.ok(p.arrow >= 24 && p.arrow <= card.height - 24);
});

test("by the right edge, the card goes below and stays in the window", () => {
  const p = placeCard({ top: 146, left: 1200, width: 204, height: 50 }, card, view);
  assert.equal(p.side, "bottom");
  assert.equal(p.top, 146 + 50 + 18);
  assert.equal(p.left, 1440 - 360 - 12);
  // The pointer still lands under the button's middle.
  assert.equal(p.arrow, 1302 - p.left);
});

test("with no room right or below, it goes left, then above", () => {
  const left = placeCard({ top: 700, left: 1200, width: 200, height: 180 }, card, view);
  assert.equal(left.side, "left");
  const top = placeCard(
    { top: 700, left: 40, width: 1360, height: 180 },
    card,
    view,
  );
  assert.equal(top.side, "top");
  assert.equal(top.top, 700 - 18 - 180);
});
