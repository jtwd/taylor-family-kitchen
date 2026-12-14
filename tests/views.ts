import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import {
  button, checkInBrowser, failure, openPage, proposedWeek, signIn, viewport, week, type Kitchen,
} from "./browser";

const widths = [320, 375, 390, 768, 1024, 1280, 1440, 1920];
const themes = ["light", "dark"] as const;
const failures: string[] = [];
const incomplete = new Set<string>();
let reflows = 0;
let scans = 0;

async function layout(page: Page, name: string) {
  const issues = await page.evaluate(() => {
    const errors: string[] = [];
    const doc = document.documentElement;
    const modal = document.querySelector<HTMLDialogElement>("dialog[open]");
    if (doc.scrollWidth > doc.clientWidth) errors.push(`page overflow ${doc.scrollWidth - doc.clientWidth}px`);
    if (modal && modal.scrollWidth > modal.clientWidth) errors.push("dialog overflow");
    for (const el of (modal ?? document).querySelectorAll<HTMLElement>(
      'a, button, input:not([type="hidden"]), select, textarea, summary, h1, h2, h3',
    )) {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height || el.classList.contains("sr-only")) continue;
      // Firefox reports a zero clientWidth for inline links even when their text fits.
      const width = el.clientWidth || el.offsetWidth;
      if (rect.left < -1 || rect.right > doc.clientWidth + 1 ||
          (el.matches("button, summary, h1, h2, h3, a") && el.scrollWidth > width + 2)) {
        errors.push(`${el.tagName}.${el.className || el.getAttribute("name") || ""} overflows`);
      }
    }
    return [...new Set(errors)];
  });
  reflows++;
  if (issues.length) failures.push(`${name} — ${issues.join(", ")}`);
}

async function audit(page: Page, name: string) {
  const result = await page.evaluate(async () => {
    const axe = (window as Window & { axe?: typeof import("axe-core") }).axe!;
    const { violations, incomplete } = await axe.run({
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    });
    return {
      issues: violations.map(rule => [rule.id, rule.nodes.length, rule.nodes[0].target, rule.nodes[0].failureSummary]),
      review: incomplete.map(rule => [rule.id, rule.nodes[0]?.target.join(" ")]),
    };
  });
  if (result.issues.length) failures.push(`${name} — ${JSON.stringify(result.issues)}`);
  for (const [rule, node] of result.review) incomplete.add(`${name.replace(/ \d+ (light|dark)$/, "")} ${rule} ${node}`);
  scans++;
}

async function check(page: Page, path: string, name: string, setup?: () => Promise<unknown>) {
  const start = failures.length;
  await openPage(page, path);
  assert.match(await page.title(), /Taylor Family Kitchen$/);
  if (setup) await setup();
  await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].filter(image => image.getBoundingClientRect().width).map(image => {
      image.loading = "eager";
      return image.decode();
    }));
  });
  for (const width of widths) {
    await page.setViewportSize(viewport(width));
    for (const colorScheme of themes) {
      await page.emulateMedia({ colorScheme });
      const label = `${name} ${width} ${colorScheme}`;
      await layout(page, label);
      await audit(page, label);
    }
  }
  await page.setViewportSize({ width: 320, height: 240 });
  await page.emulateMedia({ colorScheme: "light" });
  await layout(page, `${name} 320×240`);
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize(viewport(width));
    await layout(page, `${name} ${width} 200% text`);
  }
  console.log(`${name} — ${failures.length - start} failures`, failures.slice(start, start + 2));
}

async function test(kitchen: Kitchen) {
  const p = await kitchen.page();
  await check(p, "/sign-in", "sign-in");
  await check(p, "/sign-in?error=1", "sign-in error");
  await signIn(p);
  await check(p, "/", "home");
  await check(p, week, "weekly menu");
  await check(p, week, "day details", () => button(p, "Day details for Monday 14").click());
  await check(p, week, "week details", () => button(p, "Week details").click());
  await check(p, week + "?view=shopping", "shopping");
  await check(p, week + "?view=edward", "family notes");
  await check(p, proposedWeek, "empty week");
  await check(p, "/recipes", "recipe grid");
  await check(p, "/recipes?layout=list", "recipe list");
  await check(p, "/recipes?person=user_edward&score=0", "filters", () => p.locator(".filters summary").click());
  await check(p, "/recipes?q=nomatch", "empty library results");
  await check(p, "/recipes/3", "recipe with image");
  await check(p, "/recipes/14", "recipe without image");
  await check(p, "/recipes/new", "creation choices");
  await check(p, "/recipes/new", "recipe form validation", async () => {
    await button(p, "Type it in").click();
    await button(p, "Save recipe").click();
    await p.locator("#title-error").waitFor();
  });
  await check(p, "/recipes/3/edit", "edit recipe");
  await check(p, "/queue", "empty approvals");
  await check(p, "/family", "family");
  await check(p, "/family", "add member", () => button(p, "Add family member").click());
  await check(p, "/family", "remove member", () => button(p, "Remove Carla").click());
  await check(p, "/week/not-a-week", "not found");
  const recipeId = await kitchen.propose("recipes", { title: "Lemon roast chicken", description: "Sunday lunch with rosemary." });
  const id = await kitchen.propose("plans", {
    weekStart: "2026-12-21", slots: [{ meal: "dinner", title: "Lemon roast chicken", dayIndex: 0 }],
  });
  const suggested = await p.request.post(`/api/app/plans/${id}/suggestions`, { data: { body: "Add a side of greens." } });
  assert.equal(suggested.status(), 201);
  await check(p, "/queue", "approval queue");
  await check(p, proposedWeek + "?view=changes", "suggestions");
  await check(p, `/recipes/${recipeId}`, "proposed recipe");
  const child = await kitchen.page();
  await signIn(child, "edward");
  await check(child, week + "?view=shopping", "read-only shopping");
  console.log(`${scans} axe scans, ${reflows} layout checks. Manual review required for`, [...incomplete]);
  assert.equal(failures.length, 0, failures.join("\n"));
}

checkInBrowser(test).catch(failure);
