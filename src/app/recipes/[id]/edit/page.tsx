import { notFound, redirect } from "next/navigation";
import { RecipeEditor } from "@/components/recipe-editor";
import { HttpError } from "@/lib/access";
import { getRecipe, pageActor } from "@/lib/service";

export default async function EditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await pageActor();
  if (actor.role === "child") redirect("/recipes");
  const id = Number((await params).id);
  if (!Number.isFinite(id)) notFound();
  let data;
  try {
    data = await getRecipe(actor, id);
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) notFound();
    throw error;
  }
  const recipe = data.recipe;
  return (
    <main>
      <RecipeEditor
        mode="edit"
        recipeId={recipe.id}
        initial={{
          title: recipe.title,
          description: recipe.description ?? "",
          sourceKind: recipe.sourceKind ?? "",
          sourceLabel: recipe.sourceLabel ?? "",
          sourceUrl: recipe.sourceUrl ?? "",
          servings: recipe.servings ? String(recipe.servings) : "",
          prepMinutes: recipe.prepMinutes ? String(recipe.prepMinutes) : "",
          cookMinutes: recipe.cookMinutes ? String(recipe.cookMinutes) : "",
          ingredients: recipe.ingredients.length ? recipe.ingredients : [{ quantity: "", unit: "", item: "" }],
          stepsText: recipe.steps.join("\n"),
          tags: recipe.tags.join(", "),
          edwardPlain: recipe.edwardPlain ?? "",
          notes: recipe.notes ?? "",
          nutrition: recipe.nutrition ?? undefined,
          nutritionSource: recipe.nutritionSource ?? "manual",
          status: recipe.status === "proposed" ? "would_like" : recipe.status,
          images: data.images.map((image) => ({
            mediaId: image.mediaId,
            credit: image.credit ?? undefined,
          })),
        }}
      />
    </main>
  );
}
