"use client";

import { ArrowRight, Camera, Link2, PenLine } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import type { PhotoRead } from "@/lib/import-photo";
import type { ImportedRecipe } from "@/lib/import-url";
import { webAddress } from "@/lib/recipe-fields";
import type { RecipeDraft } from "@/lib/recipe-form";
import { Field } from "./field";
import { Bookplate } from "./recipe-art";
import { RecipeEditor } from "./recipe-editor";
import { Button, Feedback, PageHeading } from "./ui";
import { request, useAction } from "./use-action";

type UrlResult = { recipe: ImportedRecipe; mediaId: number | null };
type PhotoResult = { read: PhotoRead; mediaId: number };

export function RecipeCreator({ canReadPhotos }: { canReadPhotos: boolean }) {
  const [initial, setInitial] = useState<RecipeDraft | null>(null);
  const [url, setUrl] = useState("");
  const [invalid, setInvalid] = useState("");
  const [source, setSource] = useState<"url" | "photo">("url");
  const [photoError, setPhotoError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const action = useAction();

  function review(draft: RecipeDraft) {
    setInitial(draft);
    requestAnimationFrame(() => {
      document.getElementById("form-title")?.focus();
      window.scrollTo(0, 0);
    });
  }

  function importUrl() {
    if (!webAddress(url.trim())) {
      setInvalid("Enter a web address starting with https:// or http://.");
      document.getElementById("url")?.focus();
      return;
    }
    setSource("url");
    setPhotoError("");
    action.run(async () => {
      const { recipe, mediaId } = await request<UrlResult>("/api/app/import/url", { url: url.trim() });
      review({
        ...recipe,
        images: mediaId ? [{ mediaId }] : [],
        notice: recipe.title
          ? "Recipe imported. Check the ingredients and method against the original page before saving."
          : "We couldn’t find a recipe on that page. The link is in Sources so you can enter the details by hand.",
      });
    }, "", false);
  }

  function importPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setInvalid("");
    setSource("photo");
    action.clear();
    const error = !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)
      ? "Choose a JPEG, PNG, WebP or GIF image."
      : file.size > 6_000_000 ? "Choose a smaller photo, up to 6 MB." : "";
    setPhotoError(error);
    if (error) return;
    action.run(async () => {
      const body = new FormData();
      body.set("photo", file);
      const { mediaId, read } = await request<PhotoResult>("/api/app/import/photo", body);
      review({
        ...read,
        sourceKind: "cookbook",
        images: [{ mediaId }],
        notice: read.title
          ? "Photo attached. Check the details against the original page before saving."
          : read.configured
            ? "Photo attached. Automatic reading didn’t work. Use the full photo to check and complete the recipe by hand."
            : "Photo attached. Enter the recipe by hand, using the full photo as a reference.",
      });
    }, "", false);
  }

  if (initial) return <RecipeEditor initial={initial} onBack={() => {
    setInitial(null);
    action.clear();
    requestAnimationFrame(() => document.getElementById("url")?.focus());
  }} />;

  const reading = action.pending && source === "url";
  const uploading = action.pending && source === "photo";
  return (
    <div className="add-recipe">
      <PageHeading title={<>Add a <em>recipe</em></>}
        description="Choose how to start. You’ll review the details before saving to the family library." />
      <div className="entry-methods">
        <form className="entry-method" noValidate onSubmit={event => {
          event.preventDefault();
          if (!action.pending) importUrl();
        }}>
          <Bookplate motif={1} />
          <h2><Link2 aria-hidden="true" />From a link</h2>
          <p className="muted">Paste a recipe page to bring in its ingredients and method.</p>
          <Field name="url" type="url" label="Recipe link" placeholder="https://" autoComplete="url"
            value={url} readOnly={action.pending} error={invalid}
            onChange={event => { setUrl(event.target.value); setInvalid(""); action.clear(); }} />
          <Button type="submit" pending={reading} disabled={action.pending}>
            {reading ? "Reading recipe…" : "Import recipe"}{!reading && <ArrowRight aria-hidden="true" />}
          </Button>
          <Feedback pending={reading} error={source === "url" ? action.error : ""} message={reading ? "Reading the page and checking for a photo…" : ""} />
        </form>
        <section className="entry-method entry-manual">
          <Bookplate motif={3} />
          <h2><PenLine aria-hidden="true" />By hand</h2>
          <p className="muted">Start with a blank recipe. You can save a title and add the rest later.</p>
          <Button className="secondary" onClick={() => review({})} disabled={action.pending}>
            Type it in<ArrowRight aria-hidden="true" />
          </Button>
        </section>
        <section className="entry-method">
          <Bookplate motif={0} />
          <h2><Camera aria-hidden="true" />From a photo</h2>
          <p className="muted">{canReadPhotos
            ? "Choose a clear photo of a cookbook page. We’ll attach it and try to read the recipe."
            : "Attach a photo of a cookbook page, then type in the recipe. Automatic reading is off."}</p>
          <p className="hint" id="photo-hint">JPEG, PNG, WebP or GIF up to 6 MB</p>
          <input ref={fileInput} type="file" hidden accept="image/jpeg,image/png,image/webp,image/gif"
            aria-label="Recipe photograph" onChange={importPhoto} />
          <input ref={camera} type="file" hidden accept="image/*" capture="environment"
            aria-label="Camera photograph" onChange={importPhoto} />
          <Button className="secondary" onClick={() => fileInput.current?.click()} aria-describedby="photo-hint"
            pending={uploading} disabled={action.pending}>
            {uploading ? (canReadPhotos ? "Reading photo…" : "Uploading…") : "Choose photo"}
          </Button>
          <button className="text-link camera" type="button"
            onClick={() => camera.current?.click()} aria-describedby="photo-hint" disabled={action.pending}>
            <Camera aria-hidden="true" />Take a photo
          </button>
          <Feedback pending={uploading} error={photoError || (source === "photo" ? action.error : "")}
            message={uploading ? "Attaching your photo…" : ""} />
        </section>
      </div>
    </div>
  );
}
