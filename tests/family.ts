import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import { button, heading, link, openPage, proposedWeek, signIn, viewport, week, type Kitchen } from "./browser";

export async function management(owner: Page) {
  await owner.setViewportSize(viewport(375));
  await openPage(owner, "/family");
  await button(owner, "Add family member").click();
  const dialog = owner.getByRole("dialog");
  await button(owner, "Allow sign-in").click();
  await dialog.getByText("Enter their name.").waitFor();
  await dialog.getByRole("textbox", { name: "Name" }).fill("Sam");
  await dialog.getByRole("textbox", { name: "Email address" }).fill("sam@example.com");
  await dialog.getByRole("combobox").selectOption("child");
  await button(owner, "Allow sign-in").click();
  await button(owner, "Edit Sam").waitFor();
  await owner.getByText("Sam can now request a sign-in link.").waitFor();
  await button(owner, "Edit Sam").click();
  assert(await dialog.getByRole("textbox", { name: "Email address" }).evaluate(el => el.hasAttribute("readonly")));
  await dialog.getByRole("textbox", { name: "Name" }).fill("Samuel");
  await dialog.getByRole("combobox").selectOption("adult");
  await button(owner, "Save changes").click();
  await button(owner, "Remove Samuel").click();
  await button(owner, "Cancel").click();
  assert(await button(owner, "Remove Samuel").evaluate(el => el === document.activeElement));
  await button(owner, "Remove Samuel").click();
  await button(owner, "Remove access").click();
  await owner.getByText("Removed Samuel’s access.").waitFor();
  await button(owner, "Remove Samuel").waitFor({ state: "detached" });
  await button(owner, "Remove James").click();
  await button(owner, "Remove access").click();
  await dialog.getByRole("alert").filter({ hasText: "at least one owner" }).waitFor();
  await owner.keyboard.press("Escape");
  await owner.reload({ waitUntil: "networkidle" });
  assert.equal(await owner.locator(".people li").count(), 3);
}

async function childAccess(child: Page, proposal: number) {
  await openPage(child, week + "?view=shopping");
  assert.equal(await child.locator(".sections a").count(), 2);
  assert(await child.locator(".shop-item input").first().isDisabled());
  assert.equal((await child.request.post("/api/app/grocery", { data: {
    planId: 1, itemKey: "peas", checked: true,
  } })).status(), 403);
  await openPage(child, "/recipes/new");
  await heading(child, "Recipe library").waitFor();
  assert.equal(new URL(child.url()).pathname, "/recipes");
  assert.equal(await child.locator('option[value="proposed"]').count(), 0);
  await openPage(child, `/recipes/${proposal}`);
  await heading(child, "Page not found").waitFor();
  await openPage(child, "/recipes/1");
  assert.equal(await link(child, "Edit recipe").count(), 0);
  assert.equal(await button(child, "Estimate missing nutrients").count(), 0);
  await button(child, "It's nice").click();
  await child.locator('.scores [aria-pressed="true"]').waitFor();
  await openPage(child, "/family");
  await child.waitForURL(url => url.pathname === "/");
  await openPage(child, "/queue");
  await heading(child, "Adults review the plans").waitFor();
}

export async function approvals(owner: Page, kitchen: Kitchen) {
  const adult = await kitchen.page(1024);
  const child = await kitchen.page(375);
  await signIn(adult, "carla");
  await signIn(child, "edward");
  const proposal = await kitchen.propose("recipes", { title: "Lemon risotto" });
  await childAccess(child, proposal);
  console.log("Passed child access and rating");
  await openPage(adult, "/queue");
  assert.equal(await adult.locator(".sections a").count(), 4);
  assert.equal(await adult.locator('.sections [href="/family"]').count(), 0);
  await button(adult, "Add to library").click();
  await adult.getByText("Recipe added to the library.").waitFor();
  await heading(adult, "All caught up").waitFor();
  await openPage(child, `/recipes/${proposal}`);
  await heading(child, "Lemon risotto").waitFor();

  const other = await kitchen.propose("recipes", { title: "Leek tart" });
  await openPage(owner, `/recipes/${other}`);
  assert.equal(await owner.locator(".scores").count(), 0);
  await button(owner, "Mark as dropped").click();
  await owner.getByText("Dropped", { exact: true }).waitFor();
  await openPage(owner, "/recipes?status=dropped");
  await link(owner, "Leek tart").waitFor();

  const plan = await kitchen.propose("plans", {
    weekStart: "2026-12-21",
    slots: [
      { dayIndex: 0, meal: "dinner", recipeId: proposal },
      { dayIndex: 1, meal: "dinner", recipeId: 3 },
    ],
    days: [{ dayIndex: 2, jamesFibreG: 24 }],
  });
  await openPage(adult, proposedWeek);
  await link(adult, "Dinner Lemon risotto").waitFor();
  const roast = link(adult, "Dinner Sunday roast chicken");
  await roast.locator("img").waitFor();
  await button(adult, "Day details for Tuesday 22").click();
  await adult.getByRole("dialog").locator(".credit").filter({ hasText: "BBC" }).waitFor();
  await adult.keyboard.press("Escape");
  await button(adult, "Day details for Wednesday 23").click();
  await adult.getByRole("dialog").getByText("24 g").waitFor();
  await adult.keyboard.press("Escape");
  assert.equal(await button(adult, "Approve this week").count(), 0);
  await link(adult, "Suggest a change").click();
  await adult.getByLabel("Which meal?").selectOption({ index: 1 });
  await adult.getByLabel("Suggest a change").fill("Serve peas on the side.");
  await button(adult, "Send to James").click();
  await adult.getByText("Suggestion sent to James.").waitFor();
  await adult.getByLabel("Suggest a change").fill("Try a later dinner.");
  await button(adult, "Send to James").click();
  await adult.locator(".review-item").filter({ hasText: "Try a later dinner." }).waitFor();
  assert.equal((await adult.request.post(`/api/app/plans/${plan}/approve`)).status(), 403);
  assert.equal((await owner.request.post(`/api/app/plans/${plan}/approve`)).status(), 409);
  await openPage(owner, "/queue");
  await owner.locator(".review-item").filter({ hasText: "Serve peas" }).getByRole("button", { name: "Accept" }).click();
  await owner.getByText("Suggestion accepted.").waitFor();
  await owner.locator(".review-item").filter({ hasText: "Try a later" }).getByRole("button", { name: "Reject" }).click();
  await owner.getByText("Suggestion rejected.").waitFor();
  await owner.locator(".review-week").click();
  await button(owner, "Day details for Monday 21").click();
  await owner.getByRole("dialog").getByText(/Accepted change: Serve peas/).waitFor();
  await owner.keyboard.press("Escape");
  await button(owner, "Approve this week").click();
  await owner.getByText("Approved by James").first().waitFor();
  await button(owner, "Week details").click();
  await button(owner, "Reopen as a draft").click();
  await button(owner, "Approve this week").waitFor();
  await openPage(owner, "/week/2026-12-28");
  await owner.getByLabel("Week starting on Monday").fill("2026-12-29");
  await button(owner, "Create draft").click();
  await owner.getByText("Choose a Monday to start the week.").waitFor();
  await owner.getByLabel("Week starting on Monday").fill("2026-12-28");
  await button(owner, "Create draft").click();
  await button(owner, "Approve this week").waitFor();
  await link(owner, "Shopping list").click();
  await heading(owner, "Your list is empty").waitFor();

  const unreleased = await kitchen.propose("recipes", { title: "Carrot and fennel soup" });
  await kitchen.propose("plans", {
    weekStart: "2027-01-04", slots: [{ dayIndex: 0, meal: "dinner", recipeId: unreleased }],
  });
  await openPage(child, "/week/2027-01-04?view=changes");
  assert.equal(await link(child, "Meals").getAttribute("aria-current"), "page");
  assert.equal(await child.locator(`a[href="/recipes/${unreleased}"]`).count(), 0);
  assert.equal(await child.getByText("Carrot and fennel soup").count(), 0);
}

export async function signOut(page: Page) {
  await page.locator(".account summary").click();
  await button(page, "Sign out").click();
  await page.waitForURL("**/sign-in");
  assert.equal((await page.request.get("/api/app/recipes")).status(), 401);
}
