import test from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { builtStamp, needsBuild, sourceStamp } from "./build-stamp.mjs";

function fakeApp({ git = true } = {}) {
  const app = mkdtempSync(join(tmpdir(), "workmap-stamp-"));
  if (git) {
    const run = (c) => execSync(c, { cwd: app, stdio: "ignore" });
    run("git init -q");
    writeFileSync(join(app, "a.txt"), "1");
    run("git add a.txt");
    run('git -c user.name=t -c user.email=t@example.com commit -qm one');
  }
  return app;
}
const build = (app, stamp) => {
  mkdirSync(join(app, "dist"), { recursive: true });
  mkdirSync(join(app, "dist-server"), { recursive: true });
  writeFileSync(join(app, "dist/index.html"), "");
  writeFileSync(join(app, "dist-server/server.js"), "");
  if (stamp) writeFileSync(join(app, "dist/.build-stamp"), stamp + "\n");
};

test("an app with no build needs one", () => {
  const app = fakeApp();
  assert.equal(needsBuild(app), true);
  rmSync(app, { recursive: true, force: true });
});

test("a build from this commit is current; an older one is rebuilt", () => {
  const app = fakeApp();
  build(app, sourceStamp(app));
  assert.equal(builtStamp(app), sourceStamp(app));
  assert.equal(needsBuild(app), false);
  build(app, "0".repeat(40));
  assert.equal(needsBuild(app), true);
  // A build from before stamps existed is rebuilt too.
  rmSync(join(app, "dist/.build-stamp"));
  assert.equal(needsBuild(app), true);
  rmSync(app, { recursive: true, force: true });
});

test("outside git, an existing build is kept", () => {
  const app = fakeApp({ git: false });
  build(app);
  assert.equal(sourceStamp(app), null);
  assert.equal(needsBuild(app), false);
  rmSync(app, { recursive: true, force: true });
});
