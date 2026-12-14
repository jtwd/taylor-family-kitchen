import { redirect } from "next/navigation";
import { RecipeEditor } from "@/components/recipe-editor";
import { can } from "@/lib/access";
import { pageActor } from "@/lib/service";
import type { RecipeStatus, SourceKind } from "@/lib/types";
import { recipeData } from "../recipe-data";

export const metadata = { title: "Edit recipe" };

export default async function EditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await pageActor();
  if (!can(actor.role, "editRecipe")) redirect("/recipes");
  const { recipe, images } = await recipeData((await params).id);
  return (
    <RecipeEditor key={recipe.id} recipeId={recipe.id}
      initial={{
        title: recipe.title,
        description: recipe.description,
        sourceKind: recipe.sourceKind as SourceKind | null,
        sourceLabel: recipe.sourceLabel,
        sourceUrl: recipe.sourceUrl,
        servings: recipe.servings,
        servingsLabel: recipe.servingsLabel,
        prepMinutes: recipe.prepMinutes,
        cookMinutes: recipe.cookMinutes,
        ingredients: recipe.ingredients,
        steps: recipe.steps,
        tags: recipe.tags,
        edwardPlain: recipe.edwardPlain,
        notes: recipe.notes,
        nutrition: recipe.nutrition,
        nutritionSource: recipe.nutritionSource,
        status: recipe.status as RecipeStatus,
        images: images.map(image => ({
          mediaId: image.mediaId,
          credit: image.credit ?? undefined,
          alt: image.alt ?? undefined,
        })),
      }}
    />
  );
}
