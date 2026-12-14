import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { button, checkInBrowser, field, heading, link, openPage, signIn } from "./browser";

// Exercise the application's real upload, parsing and review path. Only the remote reader is simulated.
export async function checkPhotoReader() {
  const sample = {
    title: "Roast chicken with thyme", servings: 4, prepMinutes: 10, cookMinutes: 80,
    ingredients: [{ quantity: "1", unit: "bunch", item: "thyme" }],
    steps: ["Wash the thyme.", "Prepare the chicken."], nutrition: { protein_g: 42 },
  };
  let uploads = 0;
  const reader = createServer(async (req, res) => {
    let body = "";
    req.setEncoding("utf8");
    for await (const chunk of req) body += chunk;
    if (req.url !== "/chat/completions" || !body.includes("data:image/jpeg;base64,")) {
      res.writeHead(400).end();
      return;
    }
    if (++uploads > 1) {
      res.writeHead(503).end();
      return;
    }
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(sample) } }] }));
  });
  reader.listen(0, "127.0.0.1");
  try {
    await once(reader, "listening");
    const address = reader.address();
    assert(address && typeof address === "object");
    await checkInBrowser(async kitchen => {
      const page = await kitchen.page(390);
      await signIn(page);
      const upload = async () => {
        await openPage(page, "/recipes/new");
        await page.getByText(/try to read the recipe/).waitFor();
        await page.getByLabel("Recipe photograph").setInputFiles("data/photos/mon-roast-chicken.jpg");
        await heading(page, "Review recipe").waitFor();
      };

      await upload();
      assert.equal(await field(page, "title").inputValue(), sample.title);
      assert.equal(await field(page, "sourceKind").inputValue(), "cookbook");
      assert.equal(await field(page, "item-0").inputValue(), "thyme");
      assert.equal(await field(page, "steps").inputValue(), sample.steps.join("\n"));
      assert.equal(await field(page, "protein_g").inputValue(), "42");
      await field(page, "servings").fill("5");
      await button(page, "Save recipe").click();
      await heading(page, sample.title).waitFor();
      await link(page, "Edit recipe").click();
      await heading(page, "Edit recipe").waitFor();
      assert.equal(await field(page, "servings").inputValue(), "5");

      await upload();
      await page.getByText(/Automatic reading didn’t work/).waitFor();
      assert.equal(await field(page, "title").inputValue(), "");
      await page.locator(".edit-photo img").waitFor();
      assert.equal(uploads, 2);
    }, address.port);
    console.log("Passed photo review, correction and unavailable reader fallback");
  } finally {
    reader.close();
  }
}
