import { blankNutrition, type Nutrition } from "@/lib/types";

export type PhotoRead = {
  configured: boolean;
  title: string;
  description: string;
  servings: number | null;
  prepMinutes: number | null;
  cookMinutes: number | null;
  ingredients: { quantity: string; unit: string; item: string }[];
  steps: string[];
  nutrition: Nutrition;
  warning: string | null;
};

const PROMPT = `You extract one recipe from a photo of a cookbook or magazine page.
Reply with JSON only, no markdown, using this shape:
{"title":"","description":"","servings":null,"prepMinutes":null,"cookMinutes":null,"ingredients":[{"quantity":"","unit":"","item":""}],"steps":[""],"nutrition":{"kcal":null,"protein_g":null,"carbs_g":null,"sugars_g":null,"fat_g":null,"saturates_g":null,"fibre_g":null,"salt_g":null,"calcium_mg":null,"iron_mg":null,"vitamin_d_ug":null}}
Use metric units. Keep the writer's words. Use null when a number is not printed. Do not invent nutrition.`;

export function visionConfigured(): boolean {
  return Boolean(process.env.RECIPE_VISION_API_KEY && process.env.RECIPE_VISION_BASE_URL);
}

export async function readRecipePhoto(bytes: Buffer, mime: string): Promise<PhotoRead> {
  const empty: PhotoRead = {
    configured: visionConfigured(),
    title: "",
    description: "",
    servings: null,
    prepMinutes: null,
    cookMinutes: null,
    ingredients: [],
    steps: [],
    nutrition: blankNutrition(),
    warning: null,
  };
  if (!visionConfigured()) {
    return {
      ...empty,
      warning:
        "No vision service is configured, so the photo is attached and the recipe is left for you to type. Set RECIPE_VISION_BASE_URL, RECIPE_VISION_API_KEY and RECIPE_VISION_MODEL to fill it in automatically.",
    };
  }
  const base = process.env.RECIPE_VISION_BASE_URL!.replace(/\/$/, "");
  const model = process.env.RECIPE_VISION_MODEL || "gemini-2.0-flash";
  const response = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.RECIPE_VISION_API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: PROMPT },
            {
              type: "image_url",
              image_url: { url: `data:${mime};base64,${bytes.toString("base64")}` },
            },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok) {
    return {
      ...empty,
      warning: `The vision service returned ${response.status}. The photo is saved — type the recipe in.`,
    };
  }
  const payload = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = payload.choices?.[0]?.message?.content ?? "";
  const json = content.match(/\{[\s\S]*\}/)?.[0];
  if (!json) {
    return { ...empty, warning: "The vision service didn't return a recipe. Type it in." };
  }
  try {
    const parsed = JSON.parse(json) as Partial<PhotoRead> & { nutrition?: Nutrition };
    return {
      configured: true,
      title: String(parsed.title ?? ""),
      description: String(parsed.description ?? ""),
      servings: numberOrNull(parsed.servings),
      prepMinutes: numberOrNull(parsed.prepMinutes),
      cookMinutes: numberOrNull(parsed.cookMinutes),
      ingredients: Array.isArray(parsed.ingredients)
        ? parsed.ingredients.map((item) => ({
            quantity: String(item.quantity ?? ""),
            unit: String(item.unit ?? ""),
            item: String(item.item ?? ""),
          }))
        : [],
      steps: Array.isArray(parsed.steps) ? parsed.steps.map(String) : [],
      nutrition: { ...blankNutrition(), ...(parsed.nutrition ?? {}) },
      warning: "Check this against the page before saving. Vision can misread a line.",
    };
  } catch {
    return { ...empty, warning: "The vision service returned something we couldn't read. Type the recipe in." };
  }
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
