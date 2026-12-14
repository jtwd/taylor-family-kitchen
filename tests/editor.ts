import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import { parseRecipeHtml } from "../src/lib/import-url";
import { button, field, heading, link, openPage, viewport } from "./browser";

export async function editor(page: Page) {
  await page.setViewportSize(viewport(320));
  await openPage(page, "/recipes/new");
  await button(page, "Type it in").click();
  await heading(page, "New recipe").waitFor();
  await button(page, "Save recipe").click();
  await page.getByText("Enter a recipe title.").waitFor();
  assert(await field(page, "title").evaluate(node => node === document.activeElement));
  await field(page, "title").fill("Spring salad");
  await field(page, "description").fill("A quick lunch");
  await field(page, "tags").fill("Garden, Seasonal");
  await field(page, "servings").fill("2");
  await field(page, "servingsLabel").fill("2, with bread");
  await field(page, "prepMinutes").fill("10");
  await field(page, "cookMinutes").fill("0");
  await field(page, "quantity-0").fill("1/2");
  await button(page, "Save recipe").click();
  await page.getByText("Name this ingredient or remove the row.").waitFor();
  await field(page, "item-0").fill("cucumber");
  await button(page, "Add ingredient").click();
  await page.locator('#item-1:focus').waitFor();
  await field(page, "item-1").fill("peas");
  await field(page, "quantity-1").fill("100");
  await field(page, "unit-1").fill("g");
  await button(page, "Add ingredient").click();
  await button(page, "Remove ingredient 3").click();
  await page.locator('#item-1:focus').waitFor();
  await field(page, "steps").fill("Chop the cucumber.\nAdd peas.");
  await field(page, "edwardPlain").fill("Keep the peas separate.");
  await field(page, "notes").fill("Serve chilled.");
  await field(page, "sourceKind").selectOption("own");
  await field(page, "kcal").fill("123");
  await field(page, "salt_g").fill("0.35");
  await button(page, "Save recipe").click();
  await heading(page, "Spring salad").waitFor();
  await page.getByText("0 min", { exact: true }).waitFor();
  await page.getByText("0.35 g", { exact: true }).waitFor();
  await page.getByText("2, with bread").waitFor();
  assert.equal(await page.locator("#method li").count(), 2);
  await button(page, "Estimate missing nutrients").click();
  await page.getByText("Nutrition updated.").waitFor();
  await link(page, "Edit recipe").click();
  await heading(page, "Edit recipe").waitFor();
  assert.equal(await field(page, "cookMinutes").inputValue(), "0");
  assert.equal(await field(page, "item-1").inputValue(), "peas");
  assert.equal(await field(page, "servingsLabel").inputValue(), "2, with bread");
  assert.equal(await field(page, "salt_g").inputValue(), "0.35");
  assert.equal(await field(page, "kcal").inputValue(), "123");
  assert.notEqual(await field(page, "protein_g").inputValue(), "");
  await field(page, "title").fill("Spring pea salad");
  await field(page, "status").selectOption("favourite");
  await button(page, "Save recipe").click();
  await heading(page, "Spring pea salad").waitFor();
  await page.getByText("Our favourites", { exact: true }).waitFor();
  await page.getByText("Serve chilled.").waitFor();
}

export async function imports(page: Page) {
  await page.setViewportSize(viewport(390));
  await openPage(page, "/recipes/new");
  const url = field(page, "url");
  await url.fill("not a web address");
  await button(page, "Import recipe").click();
  await page.getByText(/Enter a web address/).waitFor();
  await url.fill("http://localhost/recipe");
  await button(page, "Import recipe").click();
  await page.getByText(/address isn't allowed/).waitFor();

  // Keep outside sites out of the suite. Exercise the real parser and review/save UI.
  const site = "https://example.org/soup";
  const recipe = parseRecipeHtml(`<script type="application/ld+json">{
    "@type":"Recipe","name":"Garden soup","recipeIngredient":["100 g peas"],"recipeInstructions":["Blend."]
  }</script>`, site);
  let release!: () => void;
  const delayed = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/app/import/url", async route => {
    await delayed;
    await route.fulfill({ json: { mediaId: null, recipe } });
  }, { times: 1 });
  await url.fill(site);
  await button(page, "Import recipe").click();
  await page.getByText("Reading recipe…", { exact: true }).waitFor();
  assert(await button(page, "Type it in").isDisabled());
  release();
  await heading(page, "Review recipe").waitFor();
  assert.equal(await field(page, "sourceUrl").inputValue(), site);
  assert.equal(await field(page, "title").inputValue(), "Garden soup");
  await button(page, "Save recipe").click();
  await heading(page, "Garden soup").waitFor();
  assert.equal(await link(page, "example.org").getAttribute("href"), site);

  await openPage(page, "/recipes/new");
  const photo = page.getByLabel("Recipe photograph");
  await photo.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not a photo") });
  await page.getByText(/Choose a JPEG/).waitFor();
  await photo.setInputFiles("data/photos/mon-roast-chicken.jpg");
  await heading(page, "Review recipe").waitFor();
  await page.getByText(/Photo attached. Enter/).waitFor();
  await field(page, "title").fill("A cookbook page");
  await field(page, "credit-0").fill("Test credit");
  await field(page, "alt-0").fill("Roast chicken on a plate");
  await button(page, "Save recipe").click();
  await heading(page, "A cookbook page").waitFor();
  await page.getByText("Test credit").waitFor();
  await page.getByAltText("Roast chicken on a plate").waitFor();
  await link(page, "Edit recipe").click();
  await heading(page, "Edit recipe").waitFor();
  assert.equal(await field(page, "credit-0").inputValue(), "Test credit");
  assert.equal(await field(page, "alt-0").inputValue(), "Roast chicken on a plate");
  await field(page, "notes").fill("Test");
  await button(page, "Save recipe").click();
  await page.getByText("Test credit").waitFor();
  await page.getByAltText("Roast chicken on a plate").waitFor();
}
