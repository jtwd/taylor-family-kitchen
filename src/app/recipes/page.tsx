import Link from "next/link";
import { listFamily, listRecipes, pageActor } from "@/lib/service";
import { STATUS_LABEL, type RecipeStatus } from "@/lib/types";

const SWATCHES = ["#c2542a", "#2f5d45", "#a56b22", "#6e4a62", "#3d5a73"];

export default async function RecipesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tag?: string; status?: string; person?: string; score?: string }>;
}) {
  const actor = await pageActor();
  const query = await searchParams;
  const [recipes, people] = await Promise.all([
    listRecipes(actor, query),
    listFamily(),
  ]);
  const tags = [...new Set(recipes.flatMap((recipe) => recipe.tags))].sort((a, b) => a.localeCompare(b, "en-GB"));
  return (
    <main>
      <h1 className="display" style={{ fontSize: "2.4rem" }}>
        Recipe library
      </h1>
      <form className="filters" action="/recipes">
        <input name="q" defaultValue={query.q} placeholder="Search recipes" aria-label="Search recipes" />
        <div className="grid-2">
          <select name="status" defaultValue={query.status ?? ""} aria-label="Status">
            <option value="">Living library</option>
            <option value="favourite">Our favourites</option>
            <option value="trying">Trying this week</option>
            <option value="would_like">Would like to try</option>
            <option value="dropped">Dropped</option>
            {actor.role !== "child" ? <option value="proposed">Proposed by Chef</option> : null}
          </select>
          <select name="tag" defaultValue={query.tag ?? ""} aria-label="Tag">
            <option value="">Any tag</option>
            {tags.map((tag) => (
              <option key={tag}>{tag}</option>
            ))}
          </select>
        </div>
        <div className="grid-2">
          <select name="person" defaultValue={query.person ?? ""} aria-label="Person">
            <option value="">Anyone</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
          <select name="score" defaultValue={query.score ?? ""} aria-label="Rating">
            <option value="">Any rating</option>
            <option value="3">I love it</option>
            <option value="2">It's nice</option>
            <option value="1">It's ok</option>
            <option value="0">Doesn't like</option>
            <option value="unrated">Not rated</option>
          </select>
        </div>
        <button className="primary" type="submit">
          Filter
        </button>
      </form>
      <div className="library">
        {recipes.map((recipe, index) => (
          <Link className="recipe-card" href={`/recipes/${recipe.id}`} key={recipe.id}>
            {recipe.imageId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/media/${recipe.imageId}`} alt="" />
            ) : (
              <div className="swatch" style={{ background: SWATCHES[index % SWATCHES.length] }}>
                {recipe.title.slice(0, 1)}
              </div>
            )}
            <div>
              <h2>{recipe.title}</h2>
              <p className="muted" style={{ margin: 0 }}>
                {STATUS_LABEL[recipe.status as RecipeStatus] ?? recipe.status}
                {recipe.nutrition?.kcal != null ? ` · ${recipe.nutrition.kcal} kcal` : ""}
              </p>
            </div>
          </Link>
        ))}
        {recipes.length === 0 ? <p>Nothing matches.</p> : null}
      </div>
    </main>
  );
}
