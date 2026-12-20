import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { shrinkPhoto } from "./components/Scan";

// Recipe photos. A household's own photo (private bucket, only they see it) wins over the
// library photo, which always comes with its credit and license.
export interface RecipePhoto {
  url: string;
  own: boolean;              // the household's own photo
  path?: string;             // own photo: object in the recipe-photos bucket
  credit?: string | null;    // library photo: who took it
  license?: string | null;
  source?: string | null;    // page the photo and its license come from
}

const BUCKET = "recipe-photos";
// Signed links to own photos last a day; the cache is dropped long before that.
const SIGN_SECONDS = 60 * 60 * 24;

let household = "";
const cache = new Map<number, RecipePhoto | null>();
const listeners = new Map<number, Set<() => void>>();
let queue = new Set<number>();
let timer: ReturnType<typeof setTimeout> | null = null;

function notify(id: number) { listeners.get(id)?.forEach((f) => f()); }

// Cards ask one by one; one batch of queries answers every card on screen.
async function flush() {
  timer = null;
  const ids = [...queue]; queue = new Set();
  const hh = household;
  for (let i = 0; i < ids.length; i += 150) {
    const part = ids.slice(i, i + 150);
    const [own, lib] = await Promise.all([
      supabase.from("recipe_photos").select("recipe_id, path").eq("household_id", hh).in("recipe_id", part),
      supabase.from("recipes").select("id, photo_url, photo_credit, photo_license, photo_source_url").in("id", part).not("photo_url", "is", null),
    ]);
    if (hh !== household) return;
    const found = new Map<number, RecipePhoto>();
    for (const r of lib.data ?? []) {
      found.set(r.id as number, { url: r.photo_url as string, own: false, credit: r.photo_credit, license: r.photo_license, source: r.photo_source_url });
    }
    const rows = (own.data ?? []) as { recipe_id: number; path: string }[];
    if (rows.length) {
      const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrls(rows.map((r) => r.path), SIGN_SECONDS);
      rows.forEach((r, k) => { const url = signed?.[k]?.signedUrl; if (url) found.set(r.recipe_id, { url, own: true, path: r.path }); });
    }
    for (const id of part) { cache.set(id, found.get(id) ?? null); notify(id); }
  }
}

function want(id: number) {
  queue.add(id);
  if (!timer) timer = setTimeout(flush, 0);
}

// Another device in the household added or removed a photo
export function photoChanged(recipeId: number) {
  cache.delete(recipeId);
  if (listeners.get(recipeId)?.size) want(recipeId);
}

export function usePhoto(householdId: string, recipeId: number): RecipePhoto | null | undefined {
  if (householdId !== household) { household = householdId; cache.clear(); queue = new Set(); }
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    let set = listeners.get(recipeId);
    if (!set) listeners.set(recipeId, (set = new Set()));
    set.add(f);
    if (!cache.has(recipeId)) want(recipeId);
    return () => { set!.delete(f); };
  }, [householdId, recipeId]);
  return cache.get(recipeId);
}

// Save a photo as the household's photo of this recipe, replacing any earlier one.
export async function addRecipePhoto(householdId: string, recipeId: number, file: File, old?: string) {
  const small = await shrinkPhoto(file, 1600);
  const path = `${householdId}/${recipeId}-${Date.now()}.jpg`;
  const up = await supabase.storage.from(BUCKET).upload(path, small, { contentType: small.type });
  if (up.error) throw up.error;
  const { error } = await supabase.from("recipe_photos")
    .upsert({ household_id: householdId, recipe_id: recipeId, path }, { onConflict: "household_id,recipe_id" });
  if (error) { await supabase.storage.from(BUCKET).remove([path]); throw error; }
  if (old) await supabase.storage.from(BUCKET).remove([old]);
  photoChanged(recipeId);
}

export async function removeRecipePhoto(householdId: string, recipeId: number, path: string) {
  const { error } = await supabase.from("recipe_photos").delete().eq("household_id", householdId).eq("recipe_id", recipeId);
  if (error) throw error;
  await supabase.storage.from(BUCKET).remove([path]);
  photoChanged(recipeId);
}
