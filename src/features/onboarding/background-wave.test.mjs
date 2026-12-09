import assert from "node:assert/strict";
import { test } from "node:test";
import {
  diagonalOf,
  frontAt,
  squareAlpha,
} from "./background-wave.ts";

test("diagonals count from the bottom-left corner to the top right", () => {
  assert.equal(diagonalOf(0, 9, 10), 0); // bottom left
  assert.equal(diagonalOf(4, 0, 10), 13); // top right of a 5x10 grid
  assert.equal(diagonalOf(1, 9, 10), diagonalOf(0, 8, 10));
});

test("squares fade in at the leading edge and out behind it", () => {
  assert.equal(squareAlpha(10, 5), 0); // not reached yet
  assert.ok(squareAlpha(10, 9.5) > 0); // fading in
  const peak = squareAlpha(10, 10.5);
  assert.ok(peak > squareAlpha(10, 13)); // fading out
  assert.ok(squareAlpha(10, 13) > squareAlpha(10, 16));
  assert.equal(squareAlpha(10, 30), 0); // long gone
});

test("the band starts off-grid and leaves it by the end", () => {
  const diagonals = 40;
  assert.equal(squareAlpha(0, frontAt(0, diagonals)), 0);
  assert.equal(squareAlpha(diagonals - 1, frontAt(1, diagonals)), 0);
  assert.ok(frontAt(0.5, diagonals) > frontAt(0.25, diagonals));
});
