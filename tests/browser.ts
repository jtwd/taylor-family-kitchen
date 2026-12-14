import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium, firefox, webkit, type Page } from "playwright-core";
import { withTestSite } from "./site";

export const week = "/week/2026-12-14";
export const proposedWeek = "/week/2026-12-21";

export type Kitchen = {
  page: (width?: number) => Promise<Page>;
  propose: (type: "recipes" | "plans", data: object) => Promise<number>;
};

export function viewport(width: number) {
  return { width, height: width >= 1024 ? 960 : width === 768 ? 1024 : 844 };
}

export async function checkInBrowser(test: (kitchen: Kitchen) => Promise<void>, readerPort?: number) {
  await withTestSite(async (baseURL, key) => {
    const engine = process.env.TEST_BROWSER || "chromium";
    assert(engine === "chromium" || engine === "firefox" || engine === "webkit", "Unknown TEST_BROWSER");
    const browser = await { chromium, firefox, webkit }[engine].launch(engine === "chromium" ? {
      executablePath: process.env.CHROMIUM_PATH ||
        ["/usr/bin/chromium", "/usr/bin/google-chrome-stable"].find(path => existsSync(path)),
    } : {});
    console.log(`Testing ${engine} ${browser.version()}`);
    const errors: string[] = [];
    try {
      const kitchen: Kitchen = {
        async page(width = 390) {
          const context = await browser.newContext({
            baseURL, viewport: viewport(width), timezoneId: "Europe/London", locale: "en-GB",
            reducedMotion: "reduce",
          });
          context.setDefaultTimeout(8000);
          context.on("page", page => {
            page.on("pageerror", error => errors.push(`${new URL(page.url()).pathname} — ${error.message.split("\n")[0]}`));
          });
          return context.newPage();
        },
        async propose(type, data) {
          const response = await fetch(`${baseURL}/api/bot/${type}`, {
            method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
            body: JSON.stringify(data),
          });
          assert.equal(response.status, 201, `Chef could not propose ${type}`);
          return (await response.json()).id;
        },
      };
      await test(kitchen);
      assert.deepEqual(errors, [], "Unexpected browser errors");
    } finally {
      await browser.close();
    }
  }, readerPort);
}

export async function openPage(page: Page, path: string) {
  await page.goto(path, { waitUntil: "networkidle" });
  await page.getByRole("heading", { level: 1 }).waitFor();
}

export async function signIn(page: Page, account = "james") {
  const email = `${account}@example.com`;
  const origin = new URL((await page.request.get("/sign-in")).url()).origin;
  const sent = await page.request.post("/api/auth/sign-in/magic-link", {
    data: { email, callbackURL: "/" }, headers: { origin },
  });
  assert.equal(sent.status(), 200, "Sign-in preview failed");
  const preview = await page.request.get(`/api/dev/sign-in-link?email=${encodeURIComponent(email)}`);
  const { url } = await preview.json();
  assert.equal(new URL(url).origin, origin);
  const verified = await page.request.get(url, { maxRedirects: 0 });
  assert.equal(verified.status(), 302);
}

export const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
export const link = (p: Page, name: string) => p.getByRole("link", { name, exact: true });
export const field = (p: Page, name: string) => p.locator(`main [name="${name}"]`);
export const heading = (p: Page, name: string | RegExp) => p.getByRole("heading", { name, exact: typeof name === "string" });

export function failure(reason: unknown) {
  const message = reason instanceof Error ? reason.stack ?? reason.message : String(reason);
  console.error(message.replace(/(token=)[^\s&"']+/g, "$1[redacted]").replace(/postgres:\/\/\S+/g, "[database]"));
  process.exitCode = 1;
}
