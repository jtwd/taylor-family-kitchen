import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import { button, checkInBrowser, failure, openPage, signIn, viewport, week } from "./browser";

const failures: string[] = [];
let targets = 0;

async function tabThrough(page: Page, name: string) {
  // Exercise the browser's own tab order and scroll behaviour. No locator auto-scrolling.
  for (let i = 0; i < 160; i++) {
    await page.keyboard.press("Tab");
    const focus = await page.evaluate(async () => {
      await new Promise(requestAnimationFrame);
      const el = document.activeElement as HTMLElement;
      if (!el || el === document.body) return null;
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const after = getComputedStyle(el, "::after");
      const ring = [style, after].some(s => s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2);
      const x = rect.left + rect.width / 2;
      const y = Math.min(rect.bottom - 1, Math.max(1, rect.top + rect.height / 2));
      const hit = document.elementFromPoint(x, y);
      return {
        target: el.tagName + "." + el.className,
        visible: !!hit && el.contains(hit),
        ring, y, top: rect.top, bottom: rect.bottom,
      };
    });
    if (!focus) return;
    if (!focus.ring || !focus.visible) {
      failures.push(`${name} tab ${i + 1} — ${JSON.stringify(focus)}`);
    }
    targets++;
  }
  throw new Error(`Tab order did not end on ${name}.`);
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
  console.log(`${targets} keyboard stops examined across menu, shopping, library, recipe, editor and family.`);
  assert.equal(failures.length, 0, failures.join("\n"));
}).catch(failure);
