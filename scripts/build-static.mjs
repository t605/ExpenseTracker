// Builds the plain-file version of the site into /out for Firebase Hosting, at the site root (no sub-folder).
// A Node script instead of "STATIC_EXPORT=1 next build" so it also works in the Windows command prompt.
// Firebase settings come from .env.local, as for `npm run dev`.
import { spawnSync } from "node:child_process";

const result = spawnSync("npx", ["next", "build"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, STATIC_EXPORT: "1", NEXT_PUBLIC_BASE_PATH: "" },
});
process.exit(result.status ?? 1);
