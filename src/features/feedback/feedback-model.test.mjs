import { test } from "node:test";
import assert from "node:assert/strict";
import { rememberName, rememberedName, thanksLine } from "./feedback-model.ts";

const memory = () => {
  const items = new Map();
  return {
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => items.set(k, v),
    removeItem: (k) => items.delete(k),
  };
};

test("the first name is remembered once given, and cleared when emptied", () => {
  const storage = memory();
  assert.equal(rememberedName(storage), "");
  rememberName(storage, "  Sam ");
  assert.equal(rememberedName(storage), "Sam");
  rememberName(storage, "");
  assert.equal(rememberedName(storage), "");
});

test("storage that throws doesn't break the form", () => {
  const broken = {
    getItem: () => { throw new Error("denied"); },
    setItem: () => { throw new Error("denied"); },
    removeItem: () => { throw new Error("denied"); },
  };
  assert.equal(rememberedName(broken), "");
  assert.doesNotThrow(() => rememberName(broken, "Sam"));
  assert.equal(rememberedName(undefined), "");
});

test("the thank-you uses the name when there is one", () => {
  assert.equal(thanksLine("Sam"), "Thanks Sam, your feedback is on its way to me.");
  assert.equal(thanksLine("  "), "Thanks, your feedback is on its way to me.");
});
