import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import { approvals, management, signOut } from "./family";
import { editor, imports } from "./editor";
import { checkPhotoReader } from "./photo";
import { mondayOnOrBefore, londonToday } from "../src/lib/weeks";
import {
  button, checkInBrowser, failure, field, heading, link, openPage, proposedWeek, viewport, week, type Kitchen,
} from "./browser";

async function authentication(page: Page) {
  await openPage(page, week);
  assert.equal(new URL(page.url()).pathname, "/sign-in");
  assert.equal(await page.title(), "Taylor Family Kitchen");
  assert.equal((await page.request.get("/api/media/1")).status(), 401);
  await page.keyboard.press("Tab");
  assert(await link(page, "Skip to content").evaluate(node => node === document.activeElement));
  await page.keyboard.press("Enter");
  assert(await page.locator("main").evaluate(node => node === document.activeElement));
  await page.getByLabel("Email address").fill("guest@example.com");
  await button(page, "Send sign-in link").click();
  await page.locator(".sign-in-form [role=alert]:visible").waitFor();
  assert.match(await page.locator(".sign-in-form [role=alert]:visible").innerText(), /family list/);
  await page.getByLabel("Email address").fill("james@example.com");
  await button(page, "Send sign-in link").click();
  await link(page, "Open the sign-in link").click();
  await page.waitForURL(`**${week}`, { waitUntil: "networkidle" });
  assert.equal(await page.locator(".sections [aria-current=page]").count(), 1);
  assert.equal(await page.locator(".sections a").count(), 5);
  assert.equal(await page.locator(".day").count(), 7);
  await page.locator(".account summary").focus();
  await page.keyboard.press("Enter");
  await button(page, "Sign out").waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await button(page, "Sign out").count(), 0);
}

async function menu(page: Page) {
  const target = button(page, "Day details for Monday 14");
  await target.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  assert(await dialog.getByText(/Energy/).isVisible());
  assert(await dialog.getByRole("link", { name: /Roast chicken/ }).isVisible());
  await page.keyboard.press("Shift+Tab");
  assert(await dialog.evaluate(node => node.contains(document.activeElement)));
  await page.keyboard.press("Escape");
  assert(await target.evaluate(node => node === document.activeElement));
  await link(page, "Next week").click();
  await heading(page, "No menu for this week yet").waitFor();
  await page.waitForURL(`**${proposedWeek}`, { waitUntil: "networkidle" });
  await link(page, "Next week").click();
  await page.waitForURL("**/week/2026-12-28", { waitUntil: "networkidle" });
  assert.equal(await page.getByLabel("Week starting on Monday").inputValue(), "2026-12-28");
  await link(page, "Previous week").click();
  await page.waitForURL(`**${proposedWeek}`, { waitUntil: "networkidle" });
  assert.equal(await page.getByLabel("Week starting on Monday").inputValue(), "2026-12-21");
  await link(page, "Previous week").click();
  await target.waitFor();
  await page.waitForURL(`**${week}`, { waitUntil: "networkidle" });
  await link(page, "Today").click();
  const monday = mondayOnOrBefore(londonToday());
  if (week.endsWith(monday)) await page.locator('[aria-current="date"]').waitFor();
  else await page.waitForURL(`**/week/${monday}#today`);
  await openPage(page, week + "#shopping");
  await heading(page, "Shopping list").waitFor();
  assert.equal(await link(page, "Shopping list").getAttribute("aria-current"), "page");
  await link(page, "For Edward").click();
  const first = page.locator(".tweak-item").first();
  await first.getByRole("button", { name: "He’ll eat this" }).click();
  await first.getByText("Accepted").waitFor();
  await first.getByRole("button", { name: "He won’t" }).click();
  await first.getByText("Refused").waitFor();
  await first.getByRole("button", { name: "Reset" }).click();
  await first.getByText("Undecided").waitFor();
}

async function shopping(page: Page) {
  await link(page, "Shopping list").click();
  const line = page.locator(".shop-item input").first();
  await line.waitFor();
  const save = () => page.waitForResponse(res => res.url().endsWith("/api/app/grocery") && res.status() === 200);
  const second = await page.locator(".shop-item").nth(1).innerText();
  await page.getByLabel("Hide bought items").check();
  await line.focus();
  let resume!: () => void;
  const paused = new Promise<void>(resolve => { resume = resolve; });
  await page.route("**/api/app/grocery", async route => {
    await paused;
    await route.continue();
  }, { times: 1 });
  await page.keyboard.press("Space");
  await page.getByText("1 of 42 bought · Saving…").waitFor();
  const saved = save();
  resume();
  await saved;
  // The count updates optimistically. Reload after the server has reconciled the list.
  await page.getByText("1 of 42 bought · 41 left").waitFor();
  assert.equal(await page.locator(".shop-item:has(:focus)").innerText(), second);
  await page.reload({ waitUntil: "networkidle" });
  assert(await line.isChecked());
  await Promise.all([save(), line.uncheck()]);
  await page.getByText("0 of 42 bought · 42 left").waitFor();
  await page.getByRole("combobox", {name: "Show"}).selectOption("az");
  assert.equal(await page.locator(".shopping-groups section").count(), 1);
  await page.route("**/api/app/grocery", route => route.fulfill({ status: 409, json: { error: "Please retry." } }), { times: 1 });
  await line.click();
  await page.getByRole("alert").filter({ hasText: "Please retry." }).waitFor();
  assert.equal(await line.isChecked(), false, "Failed update should roll back");
}

async function library(page: Page) {
  // A streamed response can send 200 and then stall on its database reads.
  const list = await page.context().newPage();
  try {
    await Promise.all([
      page.locator(".sections").getByRole("link", { name: "Recipes" }).click(),
      list.goto("/recipes?layout=list"),
    ]);
    await heading(page, "Recipe library").waitFor();
    assert.equal(await page.locator(".recipe-grid .recipe-card").count(), 14);
    assert.equal(await list.locator(".recipe-list .recipe-card").count(), 14);
    await page.locator(".recipe-card img").first().evaluate(image => (image as HTMLImageElement).decode());
  } finally {
    await list.close();
  }
  await page.getByRole("searchbox").fill("no such recipe");
  await page.keyboard.press("Enter");
  await heading(page, "No matching recipes").waitFor();
  await link(page, "Show all recipes").click();
  await page.locator(".recipe-card").first().waitFor();
  await page.locator(".filters summary").click();
  await field(page, "person").selectOption("user_edward");
  await field(page, "score").selectOption("0");
  await button(page, "Apply filters").click();
  await page.getByText("1 recipe", { exact: true }).waitFor();
  assert.match(await page.locator(".recipe-card h2").innerText(), /orzo/);
  await link(page, "List view").click();
  await page.locator(".recipe-list").waitFor();
  await link(page, "Clear all").click();
  await page.getByText("14 recipes").waitFor();
  assert.equal(await page.locator(".recipe-list .recipe-card").count(), 14);
  await page.setViewportSize(viewport(1440));
  assert.equal(await page.locator(".sections [aria-current=page]").count(), 1);
  await link(page, "Grid view").click();
  await page.locator(".recipe-grid").waitFor();
  await page.locator(".filters summary").click();
  await field(page, "status").selectOption("favourite");
  await field(page, "tag").selectOption("British");
  await button(page, "Apply filters").click();
  await link(page, "Remove tag filter, British").waitFor();
  await link(page, "Sunday roast chicken").click();
  await heading(page, "Sunday roast chicken").waitFor();
}

async function cooking(page: Page) {
  await page.locator(".dish figcaption").filter({ hasText: /BBC/ }).waitFor();
  await link(page, "Ingredients").click();
  await page.locator("#ingredients input").first().check();
  await page.getByText("1 of 7 ready").waitFor();
  await page.locator("#method input").first().check();
  await page.getByText("1 of 4 done").waitFor();
  await button(page, "Reset ingredients").click();
  await page.getByText("0 of 7 ready").waitFor();
  assert(await page.locator("#method input").first().isChecked());
  await button(page, "Reset steps").click();
  await page.getByText("0 of 4 done").waitFor();
  await button(page, "I love it").click();
  await page.locator('.scores [aria-pressed="true"]').filter({ hasText: "I love it" }).waitFor();
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await button(page, "I love it").getAttribute("aria-pressed"), "true");
  await button(page, "I love it").click();
  await page.getByText("Rating cleared.").waitFor();
  await page.locator('.scores [aria-pressed="true"]').waitFor({ state: "hidden" });
}

async function test(kitchen: Kitchen) {
  const owner = await kitchen.page();
  for (const run of [authentication, menu, shopping, library, cooking, editor, imports, management]) {
    await run(owner);
    console.log(`Passed ${run.name}`);
  }
  await approvals(owner, kitchen);
  console.log("Passed role-based approvals and suggestions");
  await signOut(owner);
  console.log("Passed sign out");
}

checkInBrowser(test).then(checkPhotoReader).catch(failure);
