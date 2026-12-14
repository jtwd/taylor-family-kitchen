import { ArrowDown, ArrowLeft, ArrowUpRight, CookingPot, Pencil, Timer, Users } from "lucide-react";
import { Link } from "@/components/link";
import { ActionGroup } from "@/components/action-group";
import { CookAlong } from "@/components/cook-along";
import { Estimate, RatingButtons, RecipeDecision } from "@/components/recipe-actions";
import { RecipeArt } from "@/components/recipe-art";
import { Disclosure } from "@/components/ui";
import { can } from "@/lib/access";
import { cookingTime, libraryUrl } from "@/lib/library";
import { nutrientFields, sourceLabels, webAddress } from "@/lib/recipe-fields";
import { SCORE_LABEL, STATUS_LABEL, type RecipeStatus, type SourceKind } from "@/lib/types";
import { recipeData } from "./recipe-data";

type PageProps = { params: Promise<{ id: string }> };
type RecipeData = Awaited<ReturnType<typeof recipeData>>;

export async function generateMetadata({ params }: PageProps) {
  const { recipe } = await recipeData((await params).id);
  return { title: recipe.title };
}

export default async function RecipePage({ params }: PageProps) {
  const { actor, recipe, images, ratings, people } = await recipeData((await params).id);
  const editable = can(actor.role, "editRecipe");
  const proposed = recipe.status === "proposed";
  const mine = ratings.find(rating => rating.userId === actor.id);
  return (
    <article className="cookbook">
      <div className="row between recipe-links">
        <Link className="text-link" href="/recipes"><ArrowLeft aria-hidden="true" />Recipes</Link>
        <a className="text-link cook-now" href="#ingredients"><ArrowDown aria-hidden="true" />Cook<span className="sr-only"> from ingredients</span></a>
        {editable && <Link href={`/recipes/${recipe.id}/edit`} className="button secondary">
          <Pencil aria-hidden="true" />Edit<span className="sr-only"> recipe</span>
        </Link>}
      </div>
      <header className="dish">
        <Gallery recipe={recipe} images={images} />
        <div className="dish-copy">
          <p className="eyebrow">{STATUS_LABEL[recipe.status as RecipeStatus]}</p>
          <h1>{recipe.title}</h1>
          {recipe.description && <p className="prose">{recipe.description}</p>}
          <Facts recipe={recipe} />
          {recipe.tags.length > 0 && <ul aria-label="Recipe tags" role="list" className="recipe-tags">
            {recipe.tags.map(tag => <li key={tag}><Link href={libraryUrl({ tag })}>{tag}</Link></li>)}
          </ul>}
          <Source recipe={recipe} />
          <ActionGroup>
            {proposed && can(actor.role, "decideRecipe") && <RecipeDecision id={recipe.id} />}
          </ActionGroup>
        </div>
      </header>

      <nav className="jump-links" aria-label="In this recipe">
        <a href="#ingredients">Ingredients</a>
        <a href="#method">Method</a>
        <a href="#nutrition">Nutrition</a>
        <a href="#ratings">Ratings</a>
      </nav>
      {(recipe.edwardPlain || recipe.unscoredNote) && (
        <div className="notice family-variation">
          {recipe.edwardPlain && <p><strong>Edward’s plain version. </strong>{recipe.edwardPlain}</p>}
          {recipe.unscoredNote && <p>{recipe.unscoredNote}</p>}
        </div>
      )}

      <CookAlong key={recipe.id} ingredients={recipe.ingredients} steps={recipe.steps} />
      {recipe.notes && <section className="section flow">
        <h2>Kitchen notes</h2>
        <p className="prose">{recipe.notes}</p>
      </section>}

      <div className="recipe-extras section divided">
        <section id="nutrition" tabIndex={-1} className="flow">
          <h2>Nutrition per serving</h2>
          <Nutrients recipe={recipe} />
          {editable && <Estimate id={recipe.id} />}
        </section>
        <section id="ratings" tabIndex={-1} className="flow">
          <h2>Family ratings</h2>
          {proposed ? <p className="muted">You can rate this recipe once it’s in the library.</p> :
            <RatingButtons recipeId={recipe.id} score={mine?.score ?? null} />}
          <dl className="data-list">
            {people.map(person => {
              const rating = ratings.find(item => item.userId === person.id);
              return (
                <div key={person.id}>
                  <dt>{person.name}{person.id === actor.id && " (you)"}</dt>
                  <dd>{rating ? SCORE_LABEL[rating.score] : <span className="muted">Not rated</span>}</dd>
                </div>
              );
            })}
          </dl>
        </section>
      </div>
    </article>
  );
}

function Gallery({ recipe, images }: Pick<RecipeData, "recipe" | "images">) {
  function photo(image: RecipeData["images"][number], index: number) {
    const alt = image.alt && image.alt !== recipe.slug ? image.alt : recipe.title;
    return (
      <figure key={image.id}>
        <a className="original" href={`/api/media/${image.mediaId}`} target="_blank" rel="noreferrer">
          <RecipeArt id={recipe.id} image={image.mediaId} alt={alt} eager={index === 0} />
          <span className="sr-only">Open full photo {index + 1} in a new tab</span>
          <span className="expand-photo"><ArrowUpRight aria-hidden="true" size={20} /></span>
        </a>
        {image.credit && <figcaption className="credit">{image.credit}</figcaption>}
      </figure>
    );
  }

  if (!images.length) return <RecipeArt id={recipe.id} image={null} />;
  return (
    <div className="flow">
      {photo(images[0], 0)}
      {images.length > 1 && (
        <Disclosure label={`More photos (${images.length - 1})`}>
          <div className="stack">{images.slice(1).map((image, i) => photo(image, i + 1))}</div>
        </Disclosure>
      )}
    </div>
  );
}

function Facts({ recipe }: Pick<RecipeData, "recipe">) {
  const servings = recipe.servingsLabel || recipe.servings;
  const prep = recipe.prepMinutes;
  const cook = recipe.cookMinutes;
  if (!servings && prep == null && cook == null) return null;
  return (
    <dl className="dish-facts">
      {prep != null && <div><dt><Timer aria-hidden="true" />Prep</dt><dd>{cookingTime(prep, 0)}</dd></div>}
      {cook != null && <div><dt><CookingPot aria-hidden="true" />Cook</dt><dd>{cookingTime(0, cook)}</dd></div>}
      {servings != null && <div><dt><Users aria-hidden="true" />Serves</dt><dd>{servings}</dd></div>}
    </dl>
  );
}

function Source({ recipe }: Pick<RecipeData, "recipe">) {
  const kind = recipe.sourceKind && Object.hasOwn(sourceLabels, recipe.sourceKind)
    ? sourceLabels[recipe.sourceKind as SourceKind] : recipe.sourceKind;
  const name = recipe.sourceLabel || recipe.sourceUrl;
  return (
    <p className="hint">
      {kind || (name ? "Source" : "Source not recorded")}{name && " · "}
      {recipe.sourceUrl && webAddress(recipe.sourceUrl) ? <a href={recipe.sourceUrl}>{name}</a> : name}
    </p>
  );
}

const origins: Record<string, string> = {
  library: "Family library (energy and protein), with estimates where available",
  jsonld: "Recipe website, with estimates for missing figures",
  estimated: "Estimates based on typical values",
  manual: "Entered by hand",
};

function Nutrients({ recipe }: Pick<RecipeData, "recipe">) {
  const { nutrition, nutritionSource, nutritionLabel } = recipe;
  return (
    <>
      {nutritionLabel && <p className="hint">{nutritionLabel}</p>}
      {nutrition ? (
        <dl className="data-list">
          {nutrientFields.map(([key, label, unit]) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>{nutrition[key] == null
                ? <><span aria-hidden="true">—</span><span className="sr-only">Unknown</span></>
                : `${nutrition[key]} ${unit}`}
              </dd>
            </div>
          ))}
        </dl>
      ) : <p className="muted">No nutrition saved yet.</p>}
      {nutritionSource && <p className="hint">{origins[nutritionSource] || nutritionSource}</p>}
      {nutrition?.note && <p className="hint">{nutrition.note}</p>}
    </>
  );
}
