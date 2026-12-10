// Builds Workmap when it isn't built yet, or when the build is from an older
// version (after git pull, npm ci rebuilds it), so it runs straight from a git
// install (`npx github:jasecoop/workmap <folder>`), which doesn't run prepack.
// Skipped when dev dependencies (needed to build) aren't installed.
import { join } from "node:path";
import { ensureBuilt } from "./build-stamp.mjs";

ensureBuilt(join(import.meta.dirname, ".."));
