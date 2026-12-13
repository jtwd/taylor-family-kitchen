import { loadEnv } from "../src/lib/load-env";

loadEnv();
const base = process.env.APP_URL ?? "http://127.0.0.1:3000";

async function sessionFor(email: string) {
  const sign = await fetch(`${base}/api/auth/sign-in/magic-link`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ email, callbackURL: "/" }),
  });
  if (!sign.ok) throw new Error(`${email} could not request a link: ${sign.status} ${await sign.text()}`);
  const link = await fetch(`${base}/api/dev/sign-in-link?email=${encodeURIComponent(email)}`);
  const { url } = (await link.json()) as { url: string | null };
  if (!url) throw new Error(`No sign-in link for ${email}`);
  const verify = await fetch(url, { redirect: "manual" });
  const cookie = verify.headers.getSetCookie().map((item) => item.split(";")[0]).join("; ");
  if (!cookie) throw new Error(`No session cookie for ${email}`);
  return cookie;
}

async function call(cookie: string | null, method: string, path: string, body?: unknown) {
  const response = await fetch(base + path, {
    method,
    headers: {
      origin: base,
      ...(cookie ? { cookie } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
      ...(path.startsWith("/api/bot") && cookie ? { authorization: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, text };
}

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

async function main() {
  const stranger = await fetch(`${base}/api/auth/sign-in/magic-link`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ email: "stranger@example.com", callbackURL: "/" }),
  });
  assert(stranger.status === 403, `stranger should be forbidden, got ${stranger.status}`);

  const james = await sessionFor("james@example.com");
  const carla = await sessionFor("carla@example.com");
  const edward = await sessionFor("edward@example.com");

  const home = await fetch(base + "/", { headers: { cookie: james } });
  const html = await home.text();
  assert(home.status === 200 && html.includes("Roast chicken"), "James should see the roast chicken plan");
  assert(html.includes("Edward week") || html.includes("Edward is here"), "Home should mark the Edward week");

  const noCookie = await call(null, "POST", "/api/app/ratings", { recipeId: 1, score: 3 });
  assert(noCookie.status === 401, `signed-out rating should be 401, got ${noCookie.status}`);

  const recipes = await call(edward, "GET", "/api/app/recipes");
  const library = JSON.parse(recipes.text) as { id: number; title: string }[];
  const orzo = library.find((recipe) => recipe.title.includes("orzo"));
  assert(orzo, "Edward can list the library");

  const edwardRate = await call(edward, "POST", "/api/app/ratings", { recipeId: orzo!.id, score: 1 });
  assert(edwardRate.status === 200, `Edward should be able to rate, got ${edwardRate.status} ${edwardRate.text}`);
  await call(edward, "POST", "/api/app/ratings", { recipeId: orzo!.id, score: 0 });

  const edwardAdd = await call(edward, "POST", "/api/app/recipes", { title: "Edward's cake" });
  assert(edwardAdd.status === 403, `Edward must not add recipes, got ${edwardAdd.status}`);

  const plans = await call(james, "GET", "/api/bot/plans");
  assert(plans.status === 401, "The plan API without the chef key should be 401");

  const key = process.env.CHEF_API_KEY;
  assert(key, "CHEF_API_KEY missing");
  const proposed = await fetch(`${base}/api/bot/plans`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json", origin: base },
    body: JSON.stringify({ weekStart: "2026-12-14", status: "approved" }),
  });
  assert(proposed.status === 403, `Chef must not approve a plan, got ${proposed.status} ${await proposed.text()}`);

  const chefRecipe = await fetch(`${base}/api/bot/recipes`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json", origin: base },
    body: JSON.stringify({
      title: "Chef's lemon chicken",
      description: "A proposal for the queue.",
      ingredients: [{ quantity: "2", unit: "", item: "chicken breasts" }],
      steps: ["Roast it."],
      tags: ["Weeknight"],
    }),
  });
  const created = (await chefRecipe.json()) as { id: number; status: string };
  assert(chefRecipe.status === 201 && created.status === "proposed", `Chef proposal failed: ${chefRecipe.status}`);

  const edwardSees = await call(edward, "GET", `/api/app/recipes/${created.id}`);
  assert(edwardSees.status === 404, `Edward must not open a proposed recipe, got ${edwardSees.status}`);

  const planList = await fetch(`${base}/api/bot/plans`, { headers: { authorization: `Bearer ${key}` } });
  const planRows = (await planList.json()) as { id: number; status: string }[];
  const approved = planRows.find((plan) => plan.status === "approved");
  assert(approved, "The seeded week should be approved");
  const carlaApprovesPlan = await call(carla, "POST", `/api/app/plans/${approved!.id}/approve`);
  assert(carlaApprovesPlan.status === 403, `Carla must not approve a week, got ${carlaApprovesPlan.status}`);

  const carlaDecides = await call(carla, "POST", `/api/app/recipes/${created.id}/decision`, {
    approve: true,
    status: "would_like",
  });
  assert(carlaDecides.status === 200, `Carla should approve a proposed recipe, got ${carlaDecides.status} ${carlaDecides.text}`);

  const suggest = await call(carla, "POST", `/api/app/plans/${approved!.id}/suggestions`, { body: "Swap Monday dinner" });
  assert(suggest.status === 409, `Suggestions on an approved week should be refused, got ${suggest.status}`);

  const jamesAllow = await call(edward, "POST", "/api/app/allowlist", {
    email: "nan@example.com",
    name: "Nan",
    role: "adult",
  });
  assert(jamesAllow.status === 403, `Edward must not edit the allowlist, got ${jamesAllow.status}`);

  const removed = await call(james, "DELETE", `/api/app/recipes/${created.id}`);
  assert(removed.status === 200, `James should be able to remove the test recipe, got ${removed.status}`);

  console.log("Permission checks passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
