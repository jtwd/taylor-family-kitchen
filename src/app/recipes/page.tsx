import Form from "next/form";
import { Link } from "@/components/link";
import { notFound } from "next/navigation";
import {
  ArrowRight, BookOpen, ChefHat, ChevronDown, Clock, Heart, LayoutGrid,
  List, Plus, Search, SearchX, SlidersHorizontal, X,
} from "lucide-react";
import { RecipeArt } from "@/components/recipe-art";
import { EmptyState, PageHeading } from "@/components/ui";
import { can } from "@/lib/access";
import {
  cookingTime, libraryUrl, matchesRating, normaliseQuery, scoreLabel,
  type LibraryQuery, type LibraryRecipe,
} from "@/lib/library";
import { libraryIndex, listFamily, listRecipes, pageActor } from "@/lib/service";
import { LIBRARY_STATUSES, SCORE_LABEL, STATUS_LABEL, type RecipeStatus } from "@/lib/types";

export const metadata = { title: "Recipe library" };

export default async function RecipesPage({ searchParams }: { searchParams: Promise<LibraryQuery> }) {
  const actor = await pageActor();
  const query = normaliseQuery(await searchParams);
  const { q, tag, status, person, score, layout } = query;
  const canReview = can(actor.role, "decideRecipe");
  if (status === "proposed" && !canReview) notFound();
  const [rows, people, index] = await Promise.all([
    listRecipes(actor, { q, tag, status }),
    listFamily(),
    libraryIndex(actor),
  ]);
  const personName = people.find(p => p.id === person)?.name;
  const recipes = rows.filter(recipe => matchesRating(recipe, person, score));
  const tags = new Set(index.flatMap(recipe => recipe.tags));
  if (tag) tags.add(tag);
  const timings = new Map(index.map(r => [r.id, cookingTime(r.prepMinutes, r.cookMinutes)]));
  const filters: [keyof LibraryQuery, string][] = [
    ["q", q], ["status", STATUS_LABEL[status as RecipeStatus]], ["tag", tag],
    ["person", personName || (person ? "Unknown person" : "")], ["score", score ? scoreLabel(score) : ""],
  ];
  const active = filters.filter(([, label]) => label);
  const reset = libraryUrl({ layout });
  return (
    <>
      <PageHeading title={<>Recipe <em>library</em></>}>
        {can(actor.role, "addRecipe") && (
          <Link className="button library-add" href="/recipes/new" aria-label="Add recipe"><Plus aria-hidden="true" /><span>Add<span> recipe</span></span></Link>
        )}
      </PageHeading>
      <Form action="/recipes" prefetch={false} role="search" className="library-tools" key={libraryUrl(query)}>
        {layout && <input type="hidden" name="layout" value={layout} />}
        <div className="search-box">
          <label>
            <span className="sr-only">Search recipes</span>
            <input name="q" type="search" defaultValue={q} placeholder="Search recipes" aria-description="Search by recipe name or ingredient" maxLength={80} />
          </label>
          <button type="submit" className="icon-button" aria-label="Search"><Search aria-hidden="true" /></button>
        </div>
        <details className="filters">
          <summary className="button secondary">
            <SlidersHorizontal aria-hidden="true" />Filters<ChevronDown aria-hidden="true" />
          </summary>
          <div className="filter-fields">
            <label className="field">Status
              <select name="status" defaultValue={status}>
                <option value="">All active recipes</option>
                {LIBRARY_STATUSES.filter(key => canReview || key !== "proposed").map(key => (
                  <option value={key} key={key}>{STATUS_LABEL[key]}</option>
                ))}
              </select>
            </label>
            <label className="field">Tag
              <select name="tag" defaultValue={tag}>
                <option value="">Any tag</option>
                {[...tags].sort((a, b) => a.localeCompare(b, "en-GB")).map(value => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label className="field">Family member
              <select name="person" defaultValue={person}>
                <option value="">Anyone</option>
                {people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label className="field">Rating
              <select name="score" defaultValue={score}>
                <option value="">Any rating</option>
                {["3", "2", "1", "0", "unrated"].map(s => <option key={s} value={s}>{scoreLabel(s)}</option>)}
              </select>
            </label>
            <button type="submit" className="button">Apply filters</button>
          </div>
        </details>
      </Form>

      {active.length > 0 && (
        <div className="active-filters" aria-label="Active filters" role="group">
          {active.map(([key, label]) => (
            <Link key={key} className="filter-link" href={libraryUrl({ ...query, [key]: "" })}
              aria-label={`Remove ${key} filter, ${label}`}>{label}<X aria-hidden="true" size={16} /></Link>
          ))}
          <Link href={reset} className="text-link">Clear all</Link>
        </div>
      )}

      <div className="results-bar row between">
        <p className="muted" role="status">{recipes.length} {recipes.length === 1 ? "recipe" : "recipes"}</p>
        <nav aria-label="Recipe layout" className="view-menu">
          {(["", "list"] as const).map(value => {
            const Icon = value === "list" ? List : LayoutGrid;
            return <Link key={value} className="icon-button" href={libraryUrl({ ...query, layout: value })}
              aria-label={value === "list" ? "List view" : "Grid view"}
              aria-current={layout === value ? "true" : undefined} scroll={false}>
              <Icon aria-hidden="true" />
            </Link>;
          })}
        </nav>
      </div>

      {recipes.length ? (
        <ul className={layout === "list" ? "recipe-list" : "recipe-grid"} role="list">
          {recipes.map((recipe, i) => (
            <li key={recipe.id}><RecipeCard recipe={recipe} time={timings.get(recipe.id)}
              eager={i < 2} person={person || actor.id} personName={personName} /></li>
          ))}
        </ul>
      ) : active.length ? (
        <EmptyState icon={<SearchX aria-hidden="true" />} title="No matching recipes">
          <p>Try a different ingredient or remove a filter.</p>
          <Link href={reset} className="button secondary">Show all recipes</Link>
        </EmptyState>
      ) : (
        <EmptyState icon={<BookOpen aria-hidden="true" />} title="No recipes yet">
          <p>Family recipes will appear here as they’re added.</p>
        </EmptyState>
      )}
    </>
  );
}

function RecipeCard({ recipe, time, person, personName, eager }: {
  recipe: LibraryRecipe;
  time?: string | null;
  person: string;
  personName?: string;
  eager: boolean;
}) {
  const rating = recipe.ratings.find(item => item.userId === person);
  const label = STATUS_LABEL[recipe.status as RecipeStatus];
  return (
    <article className="recipe-card">
      <RecipeArt id={recipe.id} image={recipe.imageId} eager={eager} />
      <div className="recipe-copy">
        <p className="recipe-status">
          {recipe.status === "favourite" && <Heart size={16} aria-hidden="true" />}
          {recipe.status === "proposed" && <ChefHat size={16} aria-hidden="true" />}
          {label}
        </p>
        <h2><Link href={`/recipes/${recipe.id}`}>{recipe.title}</Link></h2>
        <div className="card-meta">
          {time && <span><Clock aria-hidden="true" size={16} />{time}</span>}
          {recipe.nutrition?.kcal != null && <span>{recipe.nutrition.kcal} kcal</span>}
          {(rating || personName) && <span>{personName || "You"} · {rating ? SCORE_LABEL[rating.score] : "Not rated"}</span>}
        </div>
      </div>
      <ArrowRight aria-hidden="true" className="list-arrow" size={20} />
    </article>
  );
}
