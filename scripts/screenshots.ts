import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { button, checkInBrowser, failure, heading, openPage, signIn, viewport, week } from "../tests/browser";

// Capture only the disposable example kitchen. Never write proposals into a developer's app.
checkInBrowser(async kitchen => {
  const dir = "docs/screenshots";
  mkdirSync(dir, { recursive: true });
  const page = await kitchen.page();

  async function capture(name: string, width = 390, colorScheme: "light" | "dark" = "light", height = viewport(width).height) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme });
    await page.mouse.move(0, 0);
    const size = await page.evaluate(async () => {
      window.scrollTo(0, 0);
      await document.fonts.ready;
      await Promise.all([...document.images].filter(image => image.getBoundingClientRect().width).map(image => {
        image.loading = "eager";
        return image.decode();
      }));
      return { width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight };
    });
    assert.equal(size.width, width, `${name} overflows its viewport`);
    await page.screenshot({ path: `${dir}/${name}.png`, animations: "disabled", caret: "hide" });
    console.log(`${name} (${colorScheme}) — ${width}×${height}, page height ${size.height}px`);
  }

  await openPage(page, "/sign-in");
  await capture("sign-in");
  await capture("sign-in-desktop", 1440, "dark");
  await signIn(page);

  await openPage(page, week);
  await capture("home-plan");
  await capture("menu-desktop", 1440);
  await capture("menu-dark", 390, "dark");
  await capture("menu-tablet", 768);
  await capture("menu-laptop", 1280, "dark", 720);

  async function capturePlan(name: string) {
    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.mouse.move(0, 0);
    const size = await page.evaluate(async () => {
      window.scrollTo(0, 0);
      await document.fonts.ready;
      return document.documentElement.scrollWidth;
    });
    assert.equal(size, 1440, `${name} overflows its viewport`);
    await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true, animations: "disabled", caret: "hide" });
    console.log(`${name} — full page at 1440px`);
  }

  async function switchAccount(account: string) {
    await page.locator(".account summary").click();
    await button(page, "Sign out").click();
    await page.waitForURL("**/sign-in");
    await signIn(page, account);
    await openPage(page, week);
  }

  await capturePlan("plan-james");
  await openPage(page, `${week}?who=everyone`);
  await capturePlan("plan-everyone");
  await switchAccount("carla");
  await capturePlan("plan-carla");
  await switchAccount("edward");
  await capturePlan("plan-edward");
  await switchAccount("james");

  await openPage(page, week + "?view=shopping");
  for (const input of (await page.locator(".shop-item input").all()).slice(0, 2)) {
    await Promise.all([
      page.waitForResponse(response => response.url().endsWith("/api/app/grocery") && response.ok()),
      input.check(),
    ]);
  }
  await page.getByText("2 of 42 bought · 40 left").waitFor();
  await capture("shopping", 390, "dark");

  await openPage(page, "/recipes");
  await capture("library", 1440);
  await capture("library-dark", 390, "dark");
  await openPage(page, "/recipes/3");
  await capture("recipe");
  await openPage(page, "/recipes/3/edit");
  await capture("edit-recipe", 320);

  await openPage(page, "/recipes/new");
  await capture("add-recipe", 1440);
  await button(page, "Type it in").click();
  await heading(page, "New recipe").waitFor();
  await capture("add-recipe-form");

  await kitchen.propose("recipes", {
    title: "Leek and cheddar tart", description: "A crisp pastry case with buttery leeks, thyme and mature cheddar.",
  });
  const plan = await kitchen.propose("plans", {
    weekStart: "2026-12-21", slots: [{ meal: "dinner", title: "Risotto", dayIndex: 0 }],
  });
  const suggestion = await page.request.post(`/api/app/plans/${plan}/suggestions`, {
    data: { body: "Serve the risotto with roasted squash and sage." },
  });
  assert.equal(suggestion.status(), 201);
  await openPage(page, "/queue");
  await capture("approval-queue", 1280);
}).catch(failure);
