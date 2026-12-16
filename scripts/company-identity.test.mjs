import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  companyIdentityMiddleware,
  renameCompany,
} from "./company-identity.mjs";

const config = `---
id: sample-workspace
title: Sample workspace
type: company-workspace
status: active
layout_version: 2
settings:
  brand_name: Sample workspace
  locale: en-GB
---
# Sample workspace

The body stays as it is.
`;
function copy() {
  const dir = mkdtempSync(join(tmpdir(), "cs-identity-"));
  writeFileSync(join(dir, "config.md"), config);
  return dir;
}

test("renaming changes only the title line of config.md", () => {
  const dir = copy();
  try {
    const before = readFileSync(join(dir, "config.md"), "utf8");
    assert.deepEqual(renameCompany(dir, "sample-workspace", "  Ferry Yard  "), {
      id: "sample-workspace",
      name: "Ferry Yard",
    });
    const after = readFileSync(join(dir, "config.md"), "utf8");
    assert.equal(
      after,
      before.replace("title: Sample workspace", "title: Ferry Yard"),
    );
    // Names YAML would misread are quoted and read back exactly.
    renameCompany(dir, "sample-workspace", "Ferry: Yard #1");
    assert.match(
      readFileSync(join(dir, "config.md"), "utf8"),
      /^title: "Ferry: Yard #1"$/m,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an unmigrated company.md is renamed in place", () => {
  const dir = mkdtempSync(join(tmpdir(), "cs-identity-"));
  try {
    const raw = "---\nid: old-co\ntitle: Old Co\n---\n# Old Co\n\nBody stays.\n";
    writeFileSync(join(dir, "company.md"), raw);
    renameCompany(dir, "old-co", "New Co");
    assert.equal(
      readFileSync(join(dir, "company.md"), "utf8"),
      raw.replace("title: Old Co", "title: New Co"),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("empty names, other companies and unregistered IDs are refused", async () => {
  const dir = copy();
  try {
    const before = readFileSync(join(dir, "config.md"), "utf8");
    assert.throws(() => renameCompany(dir, "sample-workspace", "   "), /Enter a name/);
    assert.throws(() => renameCompany(dir, "sample-workspace", "a\nb"), /line breaks/);
    assert.throws(
      () => renameCompany(dir, "someone-else", "Ferry Yard"),
      /another company/,
    );
    assert.equal(readFileSync(join(dir, "config.md"), "utf8"), before);

    const call = (company, body, headers = {}) =>
      new Promise((resolve) => {
        const req = new EventEmitter();
        Object.assign(req, {
          url: `/api/company-identity?company=${company}`,
          method: "POST",
          headers: {
            host: "127.0.0.1:5181",
            origin: "http://127.0.0.1:5181",
            "content-type": "application/json",
            ...headers,
          },
        });
        const res = {
          setHeader() {},
          end(data) {
            resolve({ status: res.statusCode, body: JSON.parse(data) });
          },
        };
        companyIdentityMiddleware(req, res, () => resolve(null), (id) => {
          if (id !== "sample-workspace") throw new Error("Choose a registered company.");
          return dir;
        });
        req.emit("data", Buffer.from(JSON.stringify(body)));
        req.emit("end");
      });
    assert.equal((await call("nope", { title: "X" })).status, 404);
    assert.equal((await call("sample-workspace", { title: "" })).status, 400);
    assert.equal(
      (await call("sample-workspace", { title: "X" }, { origin: "https://evil.example" }))
        .status,
      403,
    );
    assert.equal(readFileSync(join(dir, "config.md"), "utf8"), before);
    const ok = await call("sample-workspace", { title: "Ferry Yard" });
    assert.deepEqual(ok, {
      status: 200,
      body: { id: "sample-workspace", name: "Ferry Yard" },
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
