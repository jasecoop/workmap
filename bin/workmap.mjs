#!/usr/bin/env node
// Workmap's command line.
//   workmap [folder]          Open the map of a Workmap folder.
//   workmap check [folder]    Check that a folder's files are valid.
//   workmap init <folder>     Start a new Workmap folder from the starter.
//   workmap link <project>    Point a project's AI at this folder's Workmaps.
import { spawn } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const usage = `Usage:
  workmap [folder] [--port <n>] [--strict-port] [--no-open]
      Open the map of a Workmap folder (default: this folder).
      The map refreshes when a file in the folder changes. If the port is
      busy, the next free one is used, unless --strict-port.
  workmap check [folder]
      Check that a Workmap folder's files are valid.
  workmap init <folder> [--name <name>]
      Start a new Workmap folder (a workspace) from the starter: AGENTS.md,
      the WORKMAP.md signpost, config.md, processes/, resources/, people/
      and the Workmap handbook. The folder may exist only if it's empty.
      The name defaults to the folder's name.
  workmap link <project> [--folder <folder>]
      Let the AI in another project find your Workmaps. Writes WORKMAP.md
      into the project, points CLAUDE.md and AGENTS.md at it, and lets
      Claude Code read the Workmap folder (default: this folder). Safe to
      run again.`;

function folderAt(folder = ".") {
  const root = resolve(folder);
  if (!existsSync(root) || !statSync(root).isDirectory())
    throw new Error(`No folder at ${root}.`);
  return root;
}

// The published package runs a bundle of the server code; a checkout runs
// the sources directly.
async function load(name) {
  const bundled = new URL(`../dist-server/${name}.js`, import.meta.url);
  return import(
    existsSync(bundled)
      ? bundled.href
      : pathToFileURL(resolve(import.meta.dirname, `../scripts/${name}.mjs`)).href
  );
}

async function check(folder) {
  const root = folderAt(folder);
  const { readBrain } = await load("compile-brain");
  const brain = readBrain(root);
  const count = (kind) => brain.index.filter((d) => d.kind === kind).length;
  const lines = [
    `pass: ${brain.index.length} records (${count("process")} processes, ${brain.tools.length} resources, ${brain.people.length} people) in ${brain.agent.name}`,
  ];
  // Steps that follow a file: a summary made from an older version of the
  // file is out of date. Not a failure; the file is still the instructions.
  const files = Object.entries(brain.stepFiles ?? {}).flatMap(([process, steps]) =>
    Object.entries(steps).map(([key, info]) => ({ process, key, ...info })),
  );
  if (files.length) {
    const stale = files.filter((f) => f.summary === "stale");
    const none = files.filter((f) => f.summary === "none");
    lines.push(
      `${files.length} steps follow a file; ${stale.length} summaries out of date, ${none.length} without a summary`,
    );
    // The fingerprint to copy into a refreshed summary's `of`.
    for (const f of [...stale, ...none])
      lines.push(
        `  ${f.summary === "stale" ? "out of date" : "no summary"}: ${f.process} ${f.key} (${f.file}) of: ${f.hash}`,
      );
  }
  return lines.join("\n");
}

function openBrowser(url) {
  const command =
    process.platform === "darwin"
      ? "open"
      : process.platform === "win32"
        ? "explorer"
        : "xdg-open";
  try {
    spawn(command, [url], { stdio: "ignore", detached: true })
      .on("error", () => {})
      .unref();
  } catch {
    // No browser on this machine: the URL is printed instead.
  }
}

async function open(args) {
  const options = { port: 4747, open: true, strict: false, folder: undefined };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--no-open") options.open = false;
    else if (args[i] === "--strict-port") options.strict = true;
    else if (args[i] === "--port") options.port = Number(args[++i]);
    else if (args[i].startsWith("-")) throw new Error(`Unknown option ${args[i]}.\n\n${usage}`);
    else options.folder = args[i];
  }
  if (!Number.isInteger(options.port) || options.port < 0 || options.port > 65535)
    throw new Error("Choose a port between 0 and 65535.");
  process.env.WORKMAP_FOLDER = folderAt(options.folder);
  const { startServer } = await load("server");
  let running;
  for (let port = options.port; !running; port++) {
    try {
      running = await startServer({ port });
    } catch (error) {
      if (error.code !== "EADDRINUSE" || options.strict || port >= options.port + 20 || options.port === 0)
        throw error;
    }
  }
  console.log(`Workmap: ${running.name} (${running.root})\n${running.url}\nWatching for changes. Press Ctrl+C to stop.`);
  if (options.open) openBrowser(running.url);
  const stop = () => running.close().then(() => process.exit(0));
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}

async function init(args) {
  let folder;
  let name;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--name") name = args[++i];
    else if (args[i].startsWith("-")) throw new Error(`Unknown option ${args[i]}.\n\n${usage}`);
    else if (folder === undefined) folder = args[i];
    else throw new Error(`Give one folder.\n\n${usage}`);
  }
  if (!folder) throw new Error(`Give the folder to create.\n\n${usage}`);
  const title = name?.trim() || basename(resolve(folder));
  const { createCompany } = await load("onboarding-setup");
  const { root } = createCompany(title, { folder });
  return `Created the Workmap folder "${title}" at ${root}\nOpen it: workmap ${JSON.stringify(root)}`;
}

async function link(args) {
  let project;
  let folder;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--folder") folder = args[++i];
    else if (args[i].startsWith("-")) throw new Error(`Unknown option ${args[i]}.\n\n${usage}`);
    else if (project === undefined) project = args[i];
    else throw new Error(`Give one project folder.\n\n${usage}`);
  }
  if (!project) throw new Error(`Give the project folder to link.\n\n${usage}`);
  const root = folderAt(folder);
  const { linkProject, workspaceInfo } = await load("workspace-home");
  const result = linkProject(project, root, workspaceInfo(root).name);
  if (!result.changes.length) return `Already linked: ${result.project}`;
  return [
    `Linked ${result.project} to ${root}`,
    ...result.changes.map((c) => `  ${c.change}: ${c.path}`),
  ].join("\n");
}

const [command, ...args] = process.argv.slice(2);
try {
  if (command === "check") console.log(await check(args[0]));
  else if (command === "link") console.log(await link(args));
  else if (command === "init") console.log(await init(args));
  else if (command === "help" || command === "--help" || command === "-h")
    console.log(usage);
  else await open(command === undefined ? [] : [command, ...args]);
} catch (error) {
  console.error(`fail: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}
