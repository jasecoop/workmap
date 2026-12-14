import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  displayPath,
  linkProject,
  workmapMarkdown,
  workspaceInfo,
} from "./workspace-home.mjs";

const temp = () => mkdtempSync(join(tmpdir(), "workmap-home-"));

function workspace() {
  const root = temp();
  writeFileSync(
    join(root, "config.md"),
    "---\nid: larkspur\ntitle: Larkspur Ceramics\n---\n# Larkspur Ceramics\n\nHow the studio makes and sells pottery.\n",
  );
  mkdirSync(join(root, "processes", "fulfil-order"), { recursive: true });
  writeFileSync(join(root, "processes", "fulfil-order", "process.md"), "---\n---\n");
  return root;
}

test("displayPath writes the home folder as ~", () => {
  assert.equal(displayPath("/home/sam/workmaps/ops", "/home/sam"), "~/workmaps/ops");
  assert.equal(displayPath("/srv/ops", "/home/sam"), "/srv/ops");
});

test("workspaceInfo reads the name, description and each Workmap's last change", () => {
  const root = workspace();
  const info = workspaceInfo(root);
  assert.equal(info.name, "Larkspur Ceramics");
  assert.equal(info.description, "How the studio makes and sells pottery.");
  assert.match(info.updated["processes/fulfil-order/process.md"], /^\d{4}-\d\d-\d\dT/);
});

test("linkProject writes WORKMAP.md, the pointers and the settings once", () => {
  const root = workspace();
  const project = temp();
  writeFileSync(join(project, "CLAUDE.md"), "# My app\n\nUse pnpm.");
  mkdirSync(join(project, ".claude"));
  writeFileSync(
    join(project, ".claude", "settings.json"),
    JSON.stringify({ permissions: { allow: ["Bash(ls)"] }, model: "x" }),
  );

  const first = linkProject(project, root, "Larkspur Ceramics");
  assert.deepEqual(
    first.changes.map((c) => `${c.path}:${c.change}`),
    [
      "WORKMAP.md:created",
      "CLAUDE.md:updated",
      "AGENTS.md:created",
      ".claude/settings.json:updated",
    ],
  );
  assert.equal(
    readFileSync(join(project, "WORKMAP.md"), "utf8"),
    workmapMarkdown(root, "Larkspur Ceramics"),
  );
  assert.equal(
    readFileSync(join(project, "CLAUDE.md"), "utf8"),
    ["# My app", "", "Use pnpm.", "", "@WORKMAP.md", ""].join("\n"),
  );
  assert.match(readFileSync(join(project, "AGENTS.md"), "utf8"), /See WORKMAP\.md/);
  const settings = JSON.parse(readFileSync(join(project, ".claude", "settings.json"), "utf8"));
  assert.deepEqual(settings.permissions, {
    allow: ["Bash(ls)"],
    additionalDirectories: [root],
  });
  assert.equal(settings.model, "x");

  // Running it again changes nothing.
  assert.deepEqual(linkProject(project, root, "Larkspur Ceramics").changes, []);
});

test("linkProject refuses a missing folder, the Workmap folder and broken settings", () => {
  const root = workspace();
  assert.throws(() => linkProject(join(root, "nope"), root), /No folder/);
  assert.throws(() => linkProject(root, root), /Workmap folder itself/);
  const project = temp();
  mkdirSync(join(project, ".claude"));
  writeFileSync(join(project, ".claude", "settings.json"), "{ nope");
  assert.throws(() => linkProject(project, root), /isn't valid JSON/);
});
