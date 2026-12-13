import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { loadEnv } from "../src/lib/load-env";

loadEnv();
const base = process.env.APP_URL ?? "http://127.0.0.1:3000";

async function sessionCookie() {
  const sign = await fetch(`${base}/api/auth/sign-in/magic-link`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ email: "james@example.com", callbackURL: "/" }),
  });
  if (!sign.ok) throw new Error(await sign.text());
  const { url } = (await (await fetch(`${base}/api/dev/sign-in-link?email=james@example.com`)).json()) as {
    url: string;
  };
  const verify = await fetch(url, { redirect: "manual" });
  const pair = verify.headers.getSetCookie()[0]?.split(";")[0] ?? "";
  const eq = pair.indexOf("=");
  return { name: pair.slice(0, eq), value: decodeURIComponent(pair.slice(eq + 1)) };
}

async function main() {
  mkdirSync("docs/screenshots", { recursive: true });
  const cookie = await sessionCookie();
  const key = process.env.CHEF_API_KEY!;
  const proposed = await fetch(`${base}/api/bot/recipes`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json", origin: base },
    body: JSON.stringify({
      title: "Lemon roast chicken",
      description: "Chef's suggestion for a later week: roast chicken with lemon and garlic.",
      tags: ["British", "Edward-friendly"],
      ingredients: [{ quantity: "1", unit: "", item: "whole chicken" }],
      steps: ["Roast until the juices run clear."],
    }),
  });
  const created = (await proposed.json()) as { id: number };
  if (!proposed.ok) throw new Error(JSON.stringify(created));

  const browser = await chromium.launch({
    executablePath: "/usr/bin/google-chrome-stable",
    headless: true,
  });
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  await page.context().addCookies([
    { name: cookie.name, value: cookie.value, url: base },
  ]);

  await page.goto(base + "/", { waitUntil: "networkidle" });
  await page.screenshot({ path: "docs/screenshots/home-plan.png" });

  const recipe = page.locator("article.day h2 a").first();
  await recipe.click();
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: "docs/screenshots/recipe.png" });

  await page.goto(base + "/recipes/new", { waitUntil: "networkidle" });
  await page.screenshot({ path: "docs/screenshots/add-recipe.png" });
  await page.getByRole("button", { name: "Type it in" }).click();
  await page.screenshot({ path: "docs/screenshots/add-recipe-form.png" });

  await page.goto(base + "/queue", { waitUntil: "networkidle" });
  await page.screenshot({ path: "docs/screenshots/approval-queue.png" });

  await browser.close();
  const removed = await fetch(`${base}/api/app/recipes/${created.id}`, {
    method: "DELETE",
    headers: { cookie: `${cookie.name}=${encodeURIComponent(cookie.value)}`, origin: base },
  });
  if (!removed.ok) throw new Error(`Could not remove the demo proposal: ${removed.status}`);
  console.log("Screenshots saved.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
