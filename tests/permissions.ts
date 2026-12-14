import { execFileSync } from "node:child_process";
import { withTestSite } from "./site";

withTestSite(async (base, key) => {
  execFileSync("tsx", ["scripts/permissions-check.ts"], {
    env: { ...process.env, APP_URL: base, CHEF_API_KEY: key },
    stdio: "inherit",
  });
}).catch(error => { console.error(error); process.exitCode = 1; });
