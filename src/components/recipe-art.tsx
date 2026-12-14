import { FoodPhoto } from "./food-photo";

export function RecipeArt({ id, image, alt, eager = false }: {
  id: number;
  image: number | null;
  alt?: string;
  eager?: boolean;
}) {
  if (image) return <FoodPhoto id={image} alt={alt} eager={eager} />;
  // A stable decorative bookplate, unrelated to the recipe's actual ingredients.
  return <span className={`bookplate motif-${(id + Math.floor(id / 4)) % 4}`} aria-hidden="true"><span /></span>;
}
