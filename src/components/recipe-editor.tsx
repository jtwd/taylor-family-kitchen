"use client";

import { ArrowLeft, ArrowUpRight, Check } from "lucide-react";
import { Link } from "@/components/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { nutrientFields, sourceLabels } from "@/lib/recipe-fields";
import { readRecipeForm, type Problems, type RecipeDraft } from "@/lib/recipe-form";
import { LIBRARY_STATUSES, SOURCE_KINDS, STATUS_LABEL } from "@/lib/types";
import { Field } from "./field";
import { FoodPhoto } from "./food-photo";
import { IngredientRows } from "./ingredient-rows";
import { Button, Feedback } from "./ui";
import { request, useAction } from "./use-action";

type EditorProps = {
  initial: RecipeDraft;
  recipeId?: number;
  onBack?: () => void;
};

export function RecipeEditor({ initial, recipeId, onBack }: EditorProps) {
  const [errors, setErrors] = useState<Problems>({});
  const [changed, setChanged] = useState(false);
  const action = useAction();
  const router = useRouter();
  const proposed = initial.status === "proposed";
  const editing = recipeId !== undefined;
  const heading = editing ? "Edit" : initial.notice ? "Review" : "New";
  const goBack = () => !changed || window.confirm("Discard your unsaved changes?");

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (action.pending) return;
    const form = event.currentTarget;
    const { recipe, errors } = readRecipeForm(new FormData(form), initial);
    setErrors(errors);
    const first = Array.from(form.elements).find(input =>
      input instanceof HTMLInputElement && errors[input.name]);
    if (first instanceof HTMLElement) {
      requestAnimationFrame(() => {
        first.focus();
        first.scrollIntoView({ block: "center" });
      });
      return;
    }

    // Leaving images out of a PATCH preserves image rows that haven't been edited.
    if (editing && recipe.images?.every((image, i) =>
      image.credit === initial.images?.[i].credit && image.alt === initial.images?.[i].alt)) {
      delete recipe.images;
    }
    action.run(async () => {
      const data = await request<{ id: number }>(
        editing ? `/api/app/recipes/${recipeId}` : "/api/app/recipes",
        recipe,
        editing ? "PATCH" : "POST",
      );
      setChanged(false);
      router.replace(`/recipes/${data.id}`);
      router.refresh();
    }, "Recipe saved.", false);
  }

  function rowsChanged(id: number) {
    setChanged(true);
    action.clear();
    setErrors(current => Object.fromEntries(Object.entries(current).filter(([name]) => ![`quantity-${id}`, `unit-${id}`, `item-${id}`].includes(name))));
  }

  function onChange(event: FormEvent<HTMLFormElement>) {
    setChanged(true);
    action.clear();
    const input = event.target;
    if (input instanceof HTMLInputElement && errors[input.name]) {
      const next = { ...errors };
      delete next[input.name];
      setErrors(next);
    }
  }

  const count = Object.keys(errors).length;
  return (
    <form noValidate className="editor" onSubmit={save} onChange={onChange}>
      <header className="editor-heading">
        {onBack ? (
          <button className="text-link" type="button" disabled={action.pending} onClick={() => { if (goBack()) onBack(); }}>
            <ArrowLeft aria-hidden="true" />Change method
          </button>
        ) : (
          <Link className="text-link" href={`/recipes/${recipeId}`} onClick={event => {
            if (action.pending || !goBack()) event.preventDefault();
          }}>
            <ArrowLeft aria-hidden="true" />Back to recipe
          </Link>
        )}
        <h1 id="form-title" tabIndex={-1}>{heading} <em>recipe</em></h1>
        <p className="hint">Only the title is required. You can add more details later.</p>
        {initial.notice && <p role="status" className="notice">{initial.notice}</p>}
        {initial.images?.[0] && (
          <a className="text-link" href={`/api/media/${initial.images[0].mediaId}`} target="_blank" rel="noreferrer">
            View original photo<ArrowUpRight aria-hidden="true" />
            <span className="sr-only">opens in a new tab</span>
          </a>
        )}
        {proposed && <p className="notice warning">Saving will move this proposal into the library with the status you choose.</p>}
      </header>

      <nav aria-label="Recipe form" className="editor-nav">
        <a href="#basics">Details</a>
        <a href="#ingredients">Ingredients</a>
        <a href="#method">Method</a>
        <a href="#family">Family notes</a>
        <a href="#sources">Sources</a>
        <a href="#nutrition">Nutrition</a>
        <a href="#save">Save</a>
      </nav>

      <fieldset disabled={action.pending} className="editor-fields">
        <legend className="sr-only">Recipe details</legend>
        <section id="basics" className="form-section" tabIndex={-1}>
          <h2>Details</h2>
          <Field name="title" label="Recipe title" required defaultValue={initial.title} error={errors.title} />
          <label className="field">Description<textarea name="description" rows={3} defaultValue={initial.description ?? ""} /></label>
          <div className="field-grid">
            <label className="field">Library status
              <select name="status" defaultValue={proposed ? "would_like" : initial.status ?? "would_like"}>
                {LIBRARY_STATUSES.filter(status => status !== "proposed").map(status =>
                  <option key={status} value={status}>{STATUS_LABEL[status]}</option>)}
              </select>
            </label>
            <Field name="tags" label="Tags, separated by commas" placeholder="Thai, Quick lunch"
              defaultValue={initial.tags?.join(", ")} error={errors.tags} />
          </div>
          <div className="field-grid time-fields">
            <Field name="servings" label="Servings" inputMode="numeric" error={errors.servings} defaultValue={initial.servings ?? ""} />
            <Field name="prepMinutes" label="Prep (minutes)" inputMode="numeric" error={errors.prepMinutes}
              defaultValue={initial.prepMinutes ?? ""} />
            <Field name="cookMinutes" label="Cook (minutes)" inputMode="numeric" error={errors.cookMinutes}
              defaultValue={initial.cookMinutes ?? ""} />
          </div>
          <Field name="servingsLabel" label="Serving description" defaultValue={initial.servingsLabel ?? ""}
            hint="Optional wording to show instead of the serving count, such as “4, with leftovers”." />
        </section>
        <IngredientRows initial={initial.ingredients} errors={errors} onRemove={rowsChanged} />
        <section id="method" className="form-section" tabIndex={-1}>
          <h2>Method</h2>
          <label className="field">Instructions, one step per line
            <textarea name="steps" rows={7} defaultValue={initial.steps?.join("\n")} />
          </label>
        </section>
        <section id="family" className="form-section" tabIndex={-1}>
          <h2>Family notes</h2>
          <label className="field">Edward’s plain version
            <textarea name="edwardPlain" defaultValue={initial.edwardPlain ?? ""} />
          </label>
          <label className="field">Kitchen notes<textarea name="notes" defaultValue={initial.notes ?? ""} /></label>
        </section>
        <section id="sources" className="form-section" tabIndex={-1}>
          <h2>Sources</h2>
          <div className="field-grid">
            <label className="field">Source
              <select name="sourceKind" defaultValue={initial.sourceKind ?? ""}>
                <option value="">Not recorded</option>
                {SOURCE_KINDS.map(kind => <option key={kind} value={kind}>{sourceLabels[kind]}</option>)}
              </select>
            </label>
            <Field name="sourceLabel" label="Author, book or show" defaultValue={initial.sourceLabel ?? ""} />
          </div>
          <Field name="sourceUrl" label="Source link" type="url" defaultValue={initial.sourceUrl ?? ""}
            placeholder="https://" error={errors.sourceUrl} />
          {initial.images?.map((image, index) => (
            <div className="edit-photo" key={index}>
              <a href={`/api/media/${image.mediaId}`} target="_blank" rel="noreferrer">
                <FoodPhoto id={image.mediaId} />
                <span className="text-link">Full photo {index + 1}<ArrowUpRight aria-hidden="true" />
                  <span className="sr-only">opens in a new tab</span>
                </span>
              </a>
              <div className="stack">
                <Field name={`credit-${index}`} label={`Photo ${index + 1} credit`} defaultValue={image.credit} />
                <Field name={`alt-${index}`} label={`Photo ${index + 1} description`} defaultValue={image.alt} />
              </div>
            </div>
          ))}
        </section>
        <section id="nutrition" className="form-section" tabIndex={-1}>
          <h2>Nutrition per serving</h2>
          <p className="hint">Leave unknown values blank. You can estimate them after saving.</p>
          <div className="field-grid nutrient-fields">
            {nutrientFields.map(([key, label, unit]) => (
              <Field key={key} name={key} label={`${label} (${unit})`} inputMode="decimal"
                defaultValue={initial.nutrition?.[key] ?? ""} error={errors[key]} />
            ))}
          </div>
          <Field name="nutritionNote" label="Nutrition notes" defaultValue={initial.nutrition?.note} error={errors.nutritionNote} />
        </section>
      </fieldset>
      <div className="editor-submit divided" id="save" tabIndex={-1}>
        <Button type="submit" pending={action.pending}>
          {!action.pending && <Check aria-hidden="true" />}{action.pending ? "Saving…" : "Save recipe"}
        </Button>
        <Feedback message={action.message} error={count
          ? `Check ${count} highlighted field${count === 1 ? "" : "s"} before saving.` : action.error} />
      </div>
    </form>
  );
}
