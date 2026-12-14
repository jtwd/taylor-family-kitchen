import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import { button, checkInBrowser, failure, openPage, signIn, viewport, week } from "./browser";

const failures: string[] = [];
let targets = 0;

async function tabThrough(page: Page, name: string) {
  const selector = "a[href], button, input, select, textarea, summary";
  const expected = await page.evaluate(selector => {
    return [...document.querySelectorAll<HTMLElement>(selector)].flatMap((el, index) => {
      if (!el.getClientRects().length || el.matches(":disabled") || getComputedStyle(el).visibility !== "visible") return [];
      if (el.closest("details:not([open])") && !el.matches("summary")) return [];
      return [{ index, name: el.getAttribute("name") || el.getAttribute("aria-label") || el.tagName + "." + el.className }];
    });
  }, selector);

  // Exercise native tab order and scrolling, without locator auto-scrolling.
  const visited = new Set<number>();
  for (let i = 0; i < 160; i++) {
    await page.keyboard.press("Tab");
    const focus = await page.evaluate(async selector => {
      const el = document.activeElement as HTMLElement;
      if (!el || el === document.body) return null;
      const index = Array.from(document.querySelectorAll(selector)).indexOf(el);
      const style = getComputedStyle(el);
      const after = getComputedStyle(el, "::after");
      const ring = [style, after].some(s => s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2);
      // WebKit can scroll a focused field into view several frames after focusin.
      for (let count = 0; count < 24; count++) {
        await new Promise(requestAnimationFrame);
        const rect = el.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        if (hit && el.contains(hit)) return { index, ring, visible: true };
      }
      return { index, ring, visible: false };
    }, selector);
    if (!focus) break;
    // Some headless browsers cycle directly to the skip link.
    if (visited.size && focus.index === expected[0]?.index) break;
    visited.add(focus.index);
    if (!focus.ring || !focus.visible) {
      const control = expected.find(item => item.index === focus.index)?.name;
      failures.push(`${name} tab ${i + 1} — ${control} ${JSON.stringify(focus)}`);
    }
    if (i === 159) failures.push(`Tab order did not end on ${name}.`);
  }
  for (const item of expected) {
    if (!visited.has(item.index)) failures.push(`${name} — skipped ${item.name}`);
  }
  targets += visited.size;
}

checkInBrowser(async kitchen => {
  const page = await kitchen.page();
  await signIn(page);
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize(viewport(width));
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light" });
    for (const path of [week, week + "?view=shopping", "/recipes", "/recipes/3", "/recipes/3/edit", "/family"]) {
      await openPage(page, path);
      if (path === "/recipes") await page.locator(".filters").evaluate(el => el.setAttribute("open", ""));
      await tabThrough(page, `${width} ${path}`);
    }
  }

  await page.setViewportSize(viewport(390));
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await openPage(page, week);
  assert(await page.locator(".menu-tabs a").first().evaluate(el =>
    getComputedStyle(el).transitionDuration.split(", ").every(duration => duration === "0s")));
  const details = button(page, "Day details for Monday 14");
  await details.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  assert(await dialog.evaluate(el => el.contains(document.activeElement)));
  await page.keyboard.press("Escape");
  assert(await details.evaluate(el => el === document.activeElement));
  console.log(`${targets} distinct keyboard stops examined across menu, shopping, library, recipe, editor and family.`);
  assert.equal(failures.length, 0, failures.join("\n"));
}).catch(failure);
