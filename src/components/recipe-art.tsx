import { FoodPhoto } from "./food-photo";

export function RecipeArt({ id, image, alt, eager = false }: {
  id: number;
  image: number | null;
  alt?: string;
  eager?: boolean;
}) {
  if (image) return <FoodPhoto id={image} alt={alt} eager={eager} />;
  return <Bookplate motif={(id + Math.floor(id / 4)) % 4} />;
}

// Decorative kitchen illustrations, independent of a recipe's actual ingredients.
export function Bookplate({ motif }: { motif: number }) {
  return <span className={`bookplate motif-${motif}`} aria-hidden="true"><span /></span>;
}
