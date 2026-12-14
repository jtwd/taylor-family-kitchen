import { notFound } from "next/navigation";
import { cache } from "react";
import { HttpError } from "@/lib/access";
import { getRecipe, pageActor } from "@/lib/service";

// Only deduplicate reads between metadata and the page within a single server request.
export const recipeData = cache(async (value: string) => {
  const actor = await pageActor();
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  try {
    const data = await getRecipe(actor, id);
    return { actor, ...data };
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) notFound();
    throw error;
  }
});
