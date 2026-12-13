import { redirect } from "next/navigation";
import { RecipeEditor } from "@/components/recipe-editor";
import { pageActor } from "@/lib/service";

export default async function NewRecipePage() {
  const actor = await pageActor();
  if (actor.role === "child") redirect("/recipes");
  return (
    <main>
      <RecipeEditor mode="new" />
    </main>
  );
}
