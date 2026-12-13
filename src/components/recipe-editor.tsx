"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { blankNutrition, type Ingredient, type Nutrition } from "@/lib/types";

type Draft = {
  title: string;
  description: string;
  sourceKind: string;
  sourceLabel: string;
  sourceUrl: string;
  servings: string;
  prepMinutes: string;
  cookMinutes: string;
  ingredients: Ingredient[];
  stepsText: string;
  tags: string;
  edwardPlain: string;
  notes: string;
  nutrition: Nutrition;
  nutritionSource: string;
  status: string;
  images: { mediaId: number; credit?: string }[];
  warning: string;
};

const empty = (): Draft => ({
  title: "",
  description: "",
  sourceKind: "",
  sourceLabel: "",
  sourceUrl: "",
  servings: "",
  prepMinutes: "",
  cookMinutes: "",
  ingredients: [{ quantity: "", unit: "", item: "" }],
  stepsText: "",
  tags: "",
  edwardPlain: "",
  notes: "",
  nutrition: blankNutrition(),
  nutritionSource: "manual",
  status: "would_like",
  images: [],
  warning: "",
});

export function RecipeEditor({
  mode,
  recipeId,
  initial,
}: {
  mode: "new" | "edit";
  recipeId?: number;
  initial?: Partial<Draft>;
}) {
  const router = useRouter();
  const [stage, setStage] = useState<"choose" | "form">(mode === "edit" || initial ? "form" : "choose");
  const [draft, setDraft] = useState<Draft>({
    ...empty(),
    ...initial,
    nutrition: initial?.nutrition ?? blankNutrition(),
    ingredients: initial?.ingredients?.length ? initial.ingredients : [{ quantity: "", unit: "", item: "" }],
  });
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function patch(partial: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...partial }));
  }

  async function fetchUrl() {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/app/import/url", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Couldn't read that page.");
      const recipe = data.recipe;
      patch({
        title: recipe.title || "",
        description: recipe.description || "",
        sourceKind: "url",
        sourceLabel: recipe.sourceLabel || "",
        sourceUrl: recipe.sourceUrl || url,
        servings: recipe.servings ? String(recipe.servings) : "",
        prepMinutes: recipe.prepMinutes ? String(recipe.prepMinutes) : "",
        cookMinutes: recipe.cookMinutes ? String(recipe.cookMinutes) : "",
        ingredients: recipe.ingredients?.length ? recipe.ingredients : [{ quantity: "", unit: "", item: "" }],
        stepsText: (recipe.steps || []).join("\n"),
        tags: (recipe.tags || []).join(", "),
        nutrition: { ...blankNutrition(), ...recipe.nutrition },
        nutritionSource: recipe.nutritionSource || "manual",
        images: data.mediaId ? [{ mediaId: data.mediaId }] : [],
        warning: recipe.title
          ? "Check this before saving. Pages don't always mark up a recipe cleanly."
          : "No schema.org recipe was on that page. Type it in, and the link is kept as the source.",
      });
      setStage("form");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read that page.");
    } finally {
      setPending(false);
    }
  }

  async function uploadPhoto(file: File) {
    setPending(true);
    setError("");
    try {
      const form = new FormData();
      form.set("photo", file);
      const response = await fetch("/api/app/import/photo", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Couldn't save that photo.");
      const read = data.read;
      patch({
        title: read.title || "",
        description: read.description || "",
        servings: read.servings ? String(read.servings) : "",
        prepMinutes: read.prepMinutes ? String(read.prepMinutes) : "",
        cookMinutes: read.cookMinutes ? String(read.cookMinutes) : "",
        ingredients: read.ingredients?.length ? read.ingredients : [{ quantity: "", unit: "", item: "" }],
        stepsText: (read.steps || []).join("\n"),
        nutrition: { ...blankNutrition(), ...(read.nutrition || {}) },
        nutritionSource: read.configured && read.title ? "manual" : "manual",
        images: [{ mediaId: data.mediaId }],
        warning: read.warning || "",
        sourceKind: draft.sourceKind || "cookbook",
      });
      setStage("form");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that photo.");
    } finally {
      setPending(false);
    }
  }

  async function save() {
    setPending(true);
    setError("");
    const body = {
      title: draft.title,
      description: draft.description,
      sourceKind: draft.sourceKind || null,
      sourceLabel: draft.sourceLabel,
      sourceUrl: draft.sourceUrl,
      servings: draft.servings ? Number(draft.servings) : null,
      prepMinutes: draft.prepMinutes ? Number(draft.prepMinutes) : null,
      cookMinutes: draft.cookMinutes ? Number(draft.cookMinutes) : null,
      ingredients: draft.ingredients.filter((item) => item.item.trim()),
      steps: draft.stepsText.split("\n").map((step) => step.trim()).filter(Boolean),
      tags: draft.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
      edwardPlain: draft.edwardPlain,
      notes: draft.notes,
      nutrition: draft.nutrition,
      nutritionSource: draft.nutritionSource,
      status: draft.status,
      images: draft.images,
    };
    try {
      const response = await fetch(mode === "edit" ? `/api/app/recipes/${recipeId}` : "/api/app/recipes", {
        method: mode === "edit" ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Couldn't save it.");
      router.push(`/recipes/${data.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save it.");
      setPending(false);
    }
  }

  if (stage === "choose") {
    return (
      <div className="choices">
        <h1 className="display" style={{ fontSize: "2.4rem", marginBottom: 0 }}>
          Add a recipe
        </h1>
        <p className="muted">Paste a link, photograph a page, or type it in. You review it before it is saved.</p>
        <div className="card">
          <strong className="display" style={{ fontSize: "1.4rem" }}>
            Paste a website link
          </strong>
          <p className="muted">If the page has a schema.org recipe, the form fills in. You still check it.</p>
          <label className="field">
            <span>Link</span>
            <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://" />
          </label>
          <button className="primary" type="button" disabled={pending || !url} onClick={fetchUrl}>
            {pending ? "Reading…" : "Fill in from this link"}
          </button>
        </div>
        <label className="choice">
          <strong>Photograph a cookbook page</strong>
          <span className="muted">
            The photo is saved either way. A vision service fills the form only when it is configured.
          </span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            style={{ marginTop: 10 }}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadPhoto(file);
            }}
          />
        </label>
        <button
          className="choice"
          type="button"
          onClick={() => {
            setStage("form");
          }}
        >
          <strong>Type it in</strong>
          <span className="muted">For your own recipes, or when a page won't import.</span>
        </button>
        {error ? <p className="error">{error}</p> : null}
      </div>
    );
  }

  const nutritionKeys: { key: keyof Nutrition; label: string }[] = [
    { key: "kcal", label: "kcal" },
    { key: "protein_g", label: "Protein g" },
    { key: "carbs_g", label: "Carbs g" },
    { key: "sugars_g", label: "Sugars g" },
    { key: "fat_g", label: "Fat g" },
    { key: "saturates_g", label: "Saturates g" },
    { key: "fibre_g", label: "Fibre g" },
    { key: "salt_g", label: "Salt g" },
    { key: "calcium_mg", label: "Calcium mg" },
    { key: "iron_mg", label: "Iron mg" },
    { key: "vitamin_d_ug", label: "Vitamin D µg" },
  ];

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <h1 className="display" style={{ fontSize: "2.2rem" }}>
        {mode === "edit" ? "Edit recipe" : "Review and save"}
      </h1>
      {draft.warning ? <p className="note">{draft.warning}</p> : null}
      {draft.images[0] ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/media/${draft.images[0].mediaId}`} alt="" style={{ borderRadius: 18, maxHeight: 240, width: "100%", objectFit: "cover" }} />
      ) : null}
      <label className="field">
        <span>Title</span>
        <input value={draft.title} required onChange={(event) => patch({ title: event.target.value })} />
      </label>
      <label className="field">
        <span>Description</span>
        <textarea value={draft.description} onChange={(event) => patch({ description: event.target.value })} />
      </label>
      <div className="grid-2">
        <label className="field">
          <span>Source</span>
          <select value={draft.sourceKind} onChange={(event) => patch({ sourceKind: event.target.value })}>
            <option value="">Not recorded</option>
            <option value="url">Website</option>
            <option value="tv">TV show</option>
            <option value="cookbook">Cookbook</option>
            <option value="own">Our own</option>
          </select>
        </label>
        <label className="field">
          <span>Status</span>
          <select value={draft.status} onChange={(event) => patch({ status: event.target.value })}>
            <option value="would_like">Would like to try</option>
            <option value="trying">Trying this week</option>
            <option value="favourite">Our favourites</option>
            <option value="dropped">Dropped</option>
          </select>
        </label>
      </div>
      <label className="field">
        <span>Where it came from</span>
        <input value={draft.sourceLabel} onChange={(event) => patch({ sourceLabel: event.target.value })} />
      </label>
      <label className="field">
        <span>Link</span>
        <input value={draft.sourceUrl} onChange={(event) => patch({ sourceUrl: event.target.value })} />
      </label>
      <div className="grid-2">
        <label className="field">
          <span>Servings</span>
          <input inputMode="numeric" value={draft.servings} onChange={(event) => patch({ servings: event.target.value })} />
        </label>
        <label className="field">
          <span>Prep minutes</span>
          <input inputMode="numeric" value={draft.prepMinutes} onChange={(event) => patch({ prepMinutes: event.target.value })} />
        </label>
      </div>
      <label className="field">
        <span>Cook minutes</span>
        <input inputMode="numeric" value={draft.cookMinutes} onChange={(event) => patch({ cookMinutes: event.target.value })} />
      </label>
      <p>
        <strong>Ingredients</strong>
      </p>
      {draft.ingredients.map((ingredient, index) => (
        <div key={index} className="grid-2" style={{ gridTemplateColumns: "70px 70px 1fr", marginBottom: 8 }}>
          <input
            aria-label="Quantity"
            placeholder="Qty"
            value={ingredient.quantity}
            onChange={(event) => {
              const ingredients = [...draft.ingredients];
              ingredients[index] = { ...ingredient, quantity: event.target.value };
              patch({ ingredients });
            }}
          />
          <input
            aria-label="Unit"
            placeholder="Unit"
            value={ingredient.unit}
            onChange={(event) => {
              const ingredients = [...draft.ingredients];
              ingredients[index] = { ...ingredient, unit: event.target.value };
              patch({ ingredients });
            }}
          />
          <input
            aria-label="Item"
            placeholder="Item"
            value={ingredient.item}
            onChange={(event) => {
              const ingredients = [...draft.ingredients];
              ingredients[index] = { ...ingredient, item: event.target.value };
              patch({ ingredients });
            }}
          />
        </div>
      ))}
      <button
        className="ghost"
        type="button"
        onClick={() => patch({ ingredients: [...draft.ingredients, { quantity: "", unit: "", item: "" }] })}
      >
        Add ingredient
      </button>
      <label className="field" style={{ marginTop: 12 }}>
        <span>Method, one step a line</span>
        <textarea value={draft.stepsText} onChange={(event) => patch({ stepsText: event.target.value })} />
      </label>
      <label className="field">
        <span>Tags, separated by commas</span>
        <input value={draft.tags} onChange={(event) => patch({ tags: event.target.value })} placeholder="Thai, quick lunch" />
      </label>
      <label className="field">
        <span>Edward's plain version</span>
        <textarea value={draft.edwardPlain} onChange={(event) => patch({ edwardPlain: event.target.value })} />
      </label>
      <label className="field">
        <span>Notes</span>
        <textarea value={draft.notes} onChange={(event) => patch({ notes: event.target.value })} />
      </label>
      <p>
        <strong>Nutrition per serving</strong>
      </p>
      <div className="grid-2">
        {nutritionKeys.map((field) => (
          <label className="field" key={field.key}>
            <span>{field.label}</span>
            <input
              inputMode="decimal"
              value={draft.nutrition[field.key] ?? ""}
              onChange={(event) => {
                const value = event.target.value;
                patch({
                  nutrition: {
                    ...draft.nutrition,
                    [field.key]: value === "" ? null : Number(value),
                  },
                });
              }}
            />
          </label>
        ))}
      </div>
      {error ? <p className="error">{error}</p> : null}
      <button className="primary" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save recipe"}
      </button>
    </form>
  );
}
