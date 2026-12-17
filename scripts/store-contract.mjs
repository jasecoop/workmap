// The checks every workspace store passes: on disk, in memory, staged, and
// Workmap Cloud's Durable Object store. Call it from a test file.
import assert from "node:assert/strict";
import test from "node:test";
import { walk } from "./workspace-store.mjs";

export function storeContract(name, make) {
  test(`${name}: write, read, list and stamp`, (t) => {
    const store = make(t);
    assert.equal(store.exists("a/b.md"), false);
    assert.equal(store.stamp("a/b.md"), null);
    assert.deepEqual(store.list("a"), []);
    store.write("a/b.md", "one");
    store.write("a/c/d.md", "two");
    store.write("top.md", "three");
    assert.equal(store.read("a/b.md"), "one");
    assert.equal(store.read("./a//b.md"), "one");
    assert.ok(store.isFile("a/b.md") && !store.isDirectory("a/b.md"));
    assert.ok(store.isDirectory("a") && store.isDirectory("a/c"));
    assert.deepEqual(store.list("a"), [
      { name: "b.md", directory: false },
      { name: "c", directory: true },
    ]);
    assert.deepEqual(walk(store), ["a/b.md", "a/c/d.md", "top.md"]);
    const stamp = store.stamp("a/b.md");
    assert.ok(stamp);
    store.write("a/b.md", "changed, and longer");
    assert.notEqual(store.stamp("a/b.md"), stamp);
    assert.equal(store.read("a/b.md"), "changed, and longer");
    assert.throws(() => store.read("missing.md"), (e) => e.code === "ENOENT");
  });
  test(`${name}: rename files and folders, remove`, (t) => {
    const store = make(t);
    store.write("p/one/process.md", "1");
    store.write("p/one/notes/x.md", "x");
    store.rename("p/one", "p/two/one");
    assert.equal(store.exists("p/one"), false);
    assert.deepEqual(walk(store), ["p/two/one/notes/x.md", "p/two/one/process.md"]);
    store.rename("p/two/one/process.md", "p/two/one/renamed.md");
    assert.equal(store.read("p/two/one/renamed.md"), "1");
    store.remove("p/two/one/renamed.md");
    store.remove("p/two/one/notes/x.md");
    assert.deepEqual(walk(store), []);
  });
  test(`${name}: paths can't leave the folder`, (t) => {
    const store = make(t);
    for (const bad of ["../x.md", "/etc/passwd", "a/../../x.md", "C:/x.md"])
      assert.throws(() => store.write(bad, "no"), /inside the workspace/);
  });
}

