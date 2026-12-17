// Rename a workspace: change the `title` in its config.md (or company.md in
// an unmigrated workspace) and nothing else. The ID never changes. Works on
// any store, so the local app and Workmap Cloud rename the same way.
import { parse } from "yaml";
import { configurationPath } from "./workspace-layout.mjs";
import { storeOf } from "./workspace-store.mjs";

export class IdentityError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function validTitle(value) {
  const title = typeof value === "string" ? value.trim() : "";
  if (!title) throw new IdentityError("Enter a name for the workspace.");
  if (title.length > 120)
    throw new IdentityError("Keep the name under 120 characters.");
  if (/[\u0000-\u001f\u007f]/.test(title))
    throw new IdentityError("The name can't contain line breaks.");
  return title;
}

// A YAML value for the title: plain when it reads back unchanged, otherwise
// double-quoted (JSON strings are valid YAML).
function yamlTitle(title) {
  try {
    if (parse(`title: ${title}`)?.title === title) return title;
  } catch {
    // Fall through to quoting.
  }
  return JSON.stringify(title);
}

export function renameCompany(root, id, value) {
  const title = validTitle(value);
  const store = storeOf(root);
  const file = configurationPath(store);
  let raw;
  try {
    raw = store.read(file);
  } catch {
    throw new IdentityError("This company has no configuration file.", 404);
  }
  const block = raw.match(/^---(\r?\n)([\s\S]*?)\r?\n---/);
  if (!block) throw new IdentityError("The company configuration is invalid.");
  const [, eol, yaml] = block;
  const meta = parse(yaml);
  if (meta?.id !== id)
    throw new IdentityError("The configuration belongs to another company.", 409);
  const line = `title: ${yamlTitle(title)}`;
  const lines = yaml.split(/\r?\n/);
  const at = lines.findIndex((l) => /^title:/.test(l));
  // A multi-line title value continues on indented lines; replace them too.
  let end = at + 1;
  while (at >= 0 && end < lines.length && /^\s+\S/.test(lines[end])) end++;
  if (at >= 0) lines.splice(at, end - at, line);
  else lines.splice(lines.findIndex((l) => /^id:/.test(l)) + 1, 0, line);
  const nextYaml = lines.join(eol);
  if (parse(nextYaml)?.title !== title || parse(nextYaml)?.id !== id)
    throw new IdentityError("The company configuration is invalid.");
  const next = raw.replace(yaml, () => nextYaml);
  store.write(file, next);
  return { id, name: title };
}

