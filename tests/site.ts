import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";

const loopback = "127.0.0.1";

async function unusedPort(port = 0) {
  const server = createServer().listen(port, loopback);
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address === "object");
  server.close();
  await once(server, "close");
  return address.port;
}

async function waitForApp(server: ChildProcess, base: string) {
  for (let i = 0; i < 100 && server.exitCode === null; i++) {
    const response = await fetch(`${base}/sign-in`).catch(() => null);
    if (response?.ok) return;
    await pause(100);
  }
  throw new Error("The isolated app did not start. Check the production build.");
}

/**
 * Never migrate, seed, or send requests to a caller-provided database or app.
 * Each run owns a fresh local cluster, random credentials and a loopback Next server.
 */
export async function withTestSite(run: (base: string, chefKey: string) => Promise<void>, readerPort?: number) {
  assert(existsSync(".next/BUILD_ID"), "Run npm run build before the browser checks.");
  // The application explicitly trusts this browser origin. Fail before setup if dev is still running.
  const port = await unusedPort(3000).catch(() => {
    throw new Error("Stop the local server on port 3000 before running the isolated tests.");
  });
  const directory = mkdtempSync(join(tmpdir(), "kitchen-test-"));
  const data = join(directory, "postgres");
  const pwFile = join(directory, "pw");
  const secret = () => randomBytes(32).toString("hex");
  const password = secret();
  // Exercise the deployed driver settings without connecting to a remote database.
  const pooled = process.env.TEST_TRANSACTION_POOL === "1";
  const dbPort = await unusedPort(pooled ? 6543 : 0);
  const pgArgs = ["-D", data, "-w"];
  let started = false;
  let server: ChildProcess | undefined;
  function cleanUp() {
    if (started) execFileSync("pg_ctl", [...pgArgs, "-m", "fast", "stop"]);
    rmSync(directory, { recursive: true, force: true });
  }
  // pg_ctl launches a detached server that would otherwise outlive an interrupted check.
  function interrupt() {
    server?.kill("SIGTERM");
    cleanUp();
    process.exit(1);
  }
  process.once("SIGINT", interrupt);
  process.once("SIGTERM", interrupt);
  try {
    writeFileSync(pwFile, password, { mode: 0o600 });
    execFileSync("initdb", ["-D", data, "-U", "tester", "--pwfile", pwFile, "--encoding=UTF8",
      "--locale=C", "--auth-host=scram-sha-256", "--auth-local=peer", "--no-sync"]);
    execFileSync("pg_ctl", [...pgArgs, "-l", join(directory, "server.log"), "-o",
      `-h ${loopback} -k '${directory}' -p ${dbPort}`, "start"]);
    started = true;
    const base = `http://${loopback}:${port}`;
    const env = {
      ...process.env,
      ...(pooled ? { VERCEL: "1" } : {}),
      NEXT_TELEMETRY_DISABLED: "1",
      DATABASE_URL: `postgres://tester:${password}@${loopback}:${dbPort}/postgres`,
      BETTER_AUTH_SECRET: secret(), CHEF_API_KEY: secret(),
      BETTER_AUTH_URL: base, APP_URL: base,
      JAMES_NAME: "James", CARLA_NAME: "Carla", EDWARD_NAME: "Edward",
      JAMES_EMAIL: "james@example.com", CARLA_EMAIL: "carla@example.com", EDWARD_EMAIL: "edward@example.com",
      MAGIC_LINK_DEV_PREVIEW: "true", RESEND_FROM: "", RESEND_API_KEY: "",
      RECIPE_VISION_API_KEY: readerPort ? secret() : "",
      RECIPE_VISION_BASE_URL: readerPort ? `http://${loopback}:${readerPort}` : "",
      RECIPE_VISION_MODEL: readerPort ? "fixture" : "",
    };
    execFileSync("tsx", ["scripts/migrate.ts"], { env });
    execFileSync("tsx", ["scripts/seed.ts"], { env });
    // Suppress the server log because local sign-in previews include short-lived links.
    server = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-H", loopback, "-p", String(port)],
      { env, stdio: ["ignore", "pipe", "ignore"] });
    let ready = false;
    server.stdout?.on("data", chunk => { if (String(chunk).includes("Ready in")) ready = true; });
    for (let i = 0; i < 100 && !ready && server.exitCode === null; i++) await pause(100);
    assert(ready, "Could not start the isolated server on port 3000");
    await waitForApp(server, base);
    await run(base, env.CHEF_API_KEY);
  } finally {
    if (server && server.exitCode === null) {
      const stopped = once(server, "exit");
      server.kill("SIGTERM");
      await stopped;
    }
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", interrupt);
    cleanUp();
  }
}
