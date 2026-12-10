// Builds Workmap when it isn't built yet, so it runs straight from a git
// install (`npx github:jasecoop/workmap <folder>`), which doesn't run prepack.
// Skipped when the build is already there, or when dev dependencies (needed to
// build) aren't installed.
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const app = join(import.meta.dirname, "..");
const built = ["dist/index.html", "dist-server/server.js"].every((f) => existsSync(join(app, f)));
const canBuild = existsSync(join(app, "node_modules/vite"));
if (!built && canBuild) execSync("npm run build", { cwd: app, stdio: "inherit" });
