import { redirect } from "next/navigation";
import { RecipeCreator } from "@/components/recipe-creator";
import { can } from "@/lib/access";
import { visionConfigured } from "@/lib/import-photo";
import { pageActor } from "@/lib/service";

export const metadata = { title: "Add a recipe" };

export default async function NewRecipePage() {
  const actor = await pageActor();
  if (!can(actor.role, "addRecipe")) redirect("/recipes");
  return <RecipeCreator canReadPhotos={visionConfigured()} />;
}
