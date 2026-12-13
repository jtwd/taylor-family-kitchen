import Link from "next/link";
import { notFound } from "next/navigation";
import { EstimateClient } from "@/components/estimate";
import { RatingButtons } from "@/components/widgets";
import { HttpError } from "@/lib/access";
import { getRecipe, pageActor } from "@/lib/service";
import { SCORE_LABEL, STATUS_LABEL, type RecipeStatus } from "@/lib/types";

export default async function RecipePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await pageActor();
  const id = Number((await params).id);
  if (!Number.isFinite(id)) notFound();
  let data;
  try {
    data = await getRecipe(actor, id);
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) notFound();
    throw error;
  }
  const { recipe, images, ratings, people } = data;
  const mine = ratings.find((rating) => actor.kind === "user" && rating.userId === actor.id);
  return (
    <main>
      <article className="recipe-hero">
        {images[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/media/${images[0].mediaId}`} alt={images[0].alt ?? ""} />
        ) : null}
        <p className="kicker">{STATUS_LABEL[recipe.status as RecipeStatus] ?? recipe.status}</p>
        <h1 className="display" style={{ fontSize: "2.6rem", margin: "4px 0" }}>
          {recipe.title}
        </h1>
        {recipe.description ? <p>{recipe.description}</p> : null}
        <div className="tags">
          {recipe.tags.map((tag) => (
            <Link className="tag" key={tag} href={`/recipes?tag=${encodeURIComponent(tag)}`}>
              {tag}
            </Link>
          ))}
        </div>
        <p className="muted">
          {recipe.servings ? `Serves ${recipe.servingsLabel || recipe.servings}` : null}
          {recipe.prepMinutes != null ? ` · ${recipe.prepMinutes} min prep` : ""}
          {recipe.cookMinutes != null ? ` · ${recipe.cookMinutes} min cook` : ""}
        </p>
        {recipe.sourceLabel || recipe.sourceUrl ? (
          <p>
            Source: {recipe.sourceKind ? `${labelKind(recipe.sourceKind)} · ` : ""}
            {recipe.sourceUrl ? (
              <a href={recipe.sourceUrl}>{recipe.sourceLabel || recipe.sourceUrl}</a>
            ) : (
              recipe.sourceLabel
            )}
          </p>
        ) : (
          <p className="muted">Source not recorded.</p>
        )}
        {images[0]?.credit ? <p className="credit">{images[0].credit}</p> : null}
        {actor.role !== "child" ? (
          <p>
            <Link className="ghost" href={`/recipes/${recipe.id}/edit`}>
              Edit
            </Link>
          </p>
        ) : null}
      </article>
      {recipe.edwardPlain ? (
        <div className="note">
          <strong>Edward's plain version. </strong>
          {recipe.edwardPlain}
          {recipe.unscoredNote ? <div>{recipe.unscoredNote}</div> : null}
        </div>
      ) : null}
      <h2>Ingredients</h2>
      <ul className="ing">
        {recipe.ingredients.map((item, index) => (
          <li key={index}>
            <span>
              {item.quantity} {item.unit}
            </span>
            <span>{item.item}</span>
          </li>
        ))}
      </ul>
      <h2>Method</h2>
      <ol className="steps">
        {recipe.steps.map((step, index) => (
          <li key={index}>{step}</li>
        ))}
      </ol>
      {recipe.notes ? <p className="note">{recipe.notes}</p> : null}
      <h2>Nutrition per serving</h2>
      {recipe.nutritionLabel ? <p className="muted">{recipe.nutritionLabel}</p> : null}
      <NutritionTable nutrition={recipe.nutrition} source={recipe.nutritionSource} />
      {actor.role !== "child" ? (
        <div>
          <p className="muted">Estimating fills only the blank nutrients. It does not replace figures already saved.</p>
          <EstimateClient id={recipe.id} />
        </div>
      ) : null}
      <h2>Ratings</h2>
      <p className="muted">1 it's ok · 2 it's nice · 3 I love it · or doesn't like.</p>
      {people.map((person) => {
        const rating = ratings.find((item) => item.userId === person.id);
        return (
          <p key={person.id}>
            <strong>{person.name}</strong>{" "}
            {rating ? SCORE_LABEL[rating.score] : <span className="muted">Not rated</span>}
          </p>
        );
      })}
      {recipe.status !== "proposed" && actor.kind === "user" ? (
        <RatingButtons recipeId={recipe.id} score={mine?.score ?? null} />
      ) : null}
    </main>
  );
}

function nutritionSourceLabel(source: string) {
  if (source === "library") return "the family library (calories and protein only)";
  if (source === "jsonld") return "the recipe page, with gaps estimated";
  if (source === "estimated") return "an estimate from typical values";
  if (source === "manual") return "typed in";
  return source;
}

function labelKind(kind: string) {
  if (kind === "url") return "Website";
  if (kind === "tv") return "TV";
  if (kind === "cookbook") return "Cookbook";
  if (kind === "own") return "Our own";
  return kind;
}

function NutritionTable({
  nutrition,
  source,
}: {
  nutrition: {
    kcal: number | null;
    protein_g: number | null;
    carbs_g: number | null;
    sugars_g: number | null;
    fat_g: number | null;
    saturates_g: number | null;
    fibre_g: number | null;
    salt_g: number | null;
    calcium_mg: number | null;
    iron_mg: number | null;
    vitamin_d_ug: number | null;
    note?: string;
  } | null;
  source: string | null;
}) {
  if (!nutrition) return <p className="muted">No nutrition saved.</p>;
  const rows: [string, number | null, string][] = [
    ["Energy", nutrition.kcal, "kcal"],
    ["Protein", nutrition.protein_g, "g"],
    ["Carbohydrate", nutrition.carbs_g, "g"],
    ["of which sugars", nutrition.sugars_g, "g"],
    ["Fat", nutrition.fat_g, "g"],
    ["of which saturates", nutrition.saturates_g, "g"],
    ["Fibre", nutrition.fibre_g, "g"],
    ["Salt", nutrition.salt_g, "g"],
    ["Calcium", nutrition.calcium_mg, "mg"],
    ["Iron", nutrition.iron_mg, "mg"],
    ["Vitamin D", nutrition.vitamin_d_ug, "µg"],
  ];
  return (
    <div className="card">
      {rows.map(([label, value, unit]) => (
        <p key={label} style={{ display: "flex", justifyContent: "space-between", margin: "4px 0" }}>
          <span>{label}</span>
          <span>{value == null ? "—" : `${value} ${unit}`}</span>
        </p>
      ))}
      {source ? <p className="credit">Where the figures came from: {nutritionSourceLabel(source)}</p> : null}
      {nutrition.note ? <p className="muted">{nutrition.note}</p> : null}
    </div>
  );
}
