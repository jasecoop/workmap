import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  cpSync,
  rmSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { companyRoot, listCompanies } from "./companies.mjs";
import { readBrain, sourceRoot } from "./compile-brain.mjs";
import { compileOverview } from "./overview-model.mjs";
import {
  saveCompanyDefinition,
  saveDefinition,
  brainMiddleware,
} from "./write-brain.mjs";
import { withoutLocalState } from "./test-fixtures.mjs";
const ferryRoot = companyRoot("ferry-yard-footwear");
test("overview stays company-scoped and Markdown edits change the revision", (t) => {
  const root = workspace(t, ferryRoot),
    before = readBrain(root);
  assert.equal(readBrain(sourceRoot).overview, null);
  assert.equal(before.overview.data_mode, "illustrative");
  assert.ok(before.overview.tasks.length > 0);
  assert.ok(before.index.some((d) => d.path === "overview.md"));
  const file = join(root, "overview.md");
  writeFileSync(
    file,
    readFileSync(file, "utf8").replace("leads: 5,", "leads: 6,"),
  );
  const after = readBrain(root);
  assert.notEqual(after.revision, before.revision);
  assert.equal(after.overview.sales_weeks[0].leads, 6);
  assert.equal(readBrain(ferryRoot).overview.sales_weeks[0].leads, 5);
});
test("overview rejects invalid counts, stale references and unsupported live data", () => {
  const brain = readBrain(ferryRoot),
    source = brain.documents.find((d) => d.kind === "overview");
  for (const [mutate, expected] of [
    [
      (d) => {
        d.sales_weeks[0].leads = -1;
      },
      /nonnegative/,
    ],
    [
      (d) => {
        d.tasks[0].assigned_to = ["other-company-person"];
      },
      /unknown task assignee/,
    ],
    [
      (d) => {
        d.tasks[0].step = "example-campaign.approve";
      },
      /unknown task step/,
    ],
    [
      (d) => {
        d.tasks[0].workflow = "missing";
      },
      /unknown task workflow/,
    ],
    [
      (d) => {
        d.tasks[0].assigned_to = [];
      },
      /assignee and reason/,
    ],
    [
      (d) => {
        d.tasks.push(d.tasks[0]);
      },
      /duplicate/,
    ],
    [
      (d) => {
        d.data_mode = "live";
      },
      /illustrative/,
    ],
  ]) {
    const doc = structuredClone(source);
    mutate(doc);
    assert.throws(
      () => compileOverview(doc, brain.processes, brain.people),
      expected,
    );
  }
});
function workspace(t, source) {
  const root = mkdtempSync(join(tmpdir(), "ctrlstn-company-"));
  cpSync(source, root, { recursive: true, filter: withoutLocalState });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
test("registry accepts only known company IDs and exposes no filesystem paths", () => {
  assert.deepEqual(
    listCompanies().map((c) => c.id),
    ["footwear-example", "ferry-yard-footwear"],
  );
  assert.ok(
    listCompanies().every((c) => Object.keys(c).sort().join(",") === "id,name"),
  );
  for (const id of [undefined, "../ferry-yard-footwear", "/tmp", "__proto__"])
    assert.throws(() => companyRoot(id), /registered company/);
});
test("company-targeted saves update only that workspace and reject another company revision", (t) => {
  const foot = workspace(t, sourceRoot),
    ferry = workspace(t, ferryRoot);
  const roots = { "footwear-example": foot, "ferry-yard-footwear": ferry };
  const resolve = (id) => {
    if (!Object.hasOwn(roots, id)) throw new Error("Unknown company");
    return roots[id];
  };
  const footRev = readBrain(foot).revision,
    ferryRev = readBrain(ferry).revision;
  assert.throws(
    () =>
      saveCompanyDefinition(
        {
          company: "ferry-yard-footwear",
          revision: footRev,
          kind: "person",
          mode: "edit",
          id: "mara-finch",
          fields: { title: "Changed" },
        },
        resolve,
      ),
    /changed since/,
  );
  assert.throws(
    () => saveCompanyDefinition({ revision: ferryRev }, resolve),
    /Unknown company/,
  );
  saveCompanyDefinition(
    {
      company: "ferry-yard-footwear",
      revision: ferryRev,
      kind: "person",
      mode: "edit",
      id: "mara-finch",
      fields: { title: "Edited in isolated test" },
    },
    resolve,
  );
  assert.equal(readBrain(foot).revision, footRev);
  assert.equal(
    readBrain(ferry).people.find((p) => p.id === "mara-finch").title,
    "Edited in isolated test",
  );
  assert.equal(
    readBrain(ferryRoot).people.find((p) => p.id === "mara-finch").title,
    "Mara Finch",
  );
});
test("snapshot API requires an explicit registered company and returns the matching identity", () => {
  function request(url) {
    let status, body;
    brainMiddleware(
      { url, method: "GET", headers: { host: "127.0.0.1:5181" } },
      {
        set statusCode(v) {
          status = v;
        },
        setHeader() {},
        end(v) {
          body = JSON.parse(v);
        },
      },
      () => {},
    );
    return { status, body };
  }
  assert.equal(request("/api/brain/snapshot").status, 400);
  assert.equal(request("/api/brain/snapshot?company=../other").status, 400);
  const ferry = request("/api/brain/snapshot?company=ferry-yard-footwear");
  assert.equal(ferry.status, 200);
  assert.equal(ferry.body.company, "ferry-yard-footwear");
  assert.equal(ferry.body.people.length, 3);
  const foot = request("/api/brain/snapshot?company=footwear-example");
  assert.equal(foot.body.people.length, 0);
});

