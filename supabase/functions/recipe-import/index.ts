// Recipe import: turn a recipe web page or a PDF into a draft for the recipe editor.
//
// Nothing is saved here. The draft goes back to the app, the person checks and edits it, and saving
// goes through the import_my_recipe database function, which keeps the recipe private to the
// household with its source credited.
//
//   { action: "url", url }                  -> reads schema.org Recipe data on the page if it has it,
//                                              otherwise the page text, then tidies it with Claude
//   { action: "pdf", file_name, pdf_base64 } -> Claude reads the PDF
//   { action: "text", text, url? }          -> Claude reads recipe text the person pasted
//   { action: "photos", photos: [{ media_type, data }], book?, author? }
//                                            -> Claude reads photos of cookbook or magazine pages,
//                                              recipe cards or screenshots, in order
//
// A link to a YouTube, TikTok, Instagram, Facebook or Pinterest post goes through readSocial: the
// recipe is taken from the caption or video description, else the creator's site linked from it,
// else (YouTube) the video's captions. It is credited to the creator.
//
// Many recipe sites turn away requests from cloud servers. When a site refuses us, Claude's own
// web fetch tool (run by Anthropic) reads the page instead, and if that fails too the person is
// asked to paste the recipe or save the page as a PDF.
//
// Runs on Supabase Edge Functions; calls Claude with the ANTHROPIC_API_KEY secret.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";
import {
  type Platform, type SocialPost, captionText, creditFor, looksLikeRecipe, parseInstagramMeta, parseOgPost, parseYouTubePage,
  pickTrack, recipeLinks, socialPlatform, youtubeId,
} from "./social.ts";

// Copying a recipe is simple transcription, so the small, cheap model does it. If Haiku errors or
// declines, the same request is retried once on Opus (with Opus's own refusal fallbacks).
const MODEL = "claude-haiku-5-5";
const BACKUP_MODEL = "claude-opus-5-5";
const MAX_PAGE_BYTES = 4 * 1024 * 1024;   // HTML we read from a site
const MAX_PDF_BYTES = 8 * 1024 * 1024;    // PDF upload or PDF link
const MAX_PHOTOS = 8;                     // cookbook pages or screenshots in one import
const MAX_PHOTO_BYTES = 3_700_000;        // each photo, under Claude's 5 MB per image once base64
const MAX_PHOTOS_BYTES = 16 * 1024 * 1024; // all photos together
const MAX_TEXT_CHARS = 60_000;            // page text sent to the model when there's no recipe data
const FETCH_TIMEOUT_MS = 12_000;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// A problem the person can fix. `next` points the app at the import tab that will work instead.
class UserError extends Error {
  constructor(message: string, public next?: "text" | "photos") { super(message); }
}
// The site answered but wouldn't give us the page (bot wall, sign-in, rate limit) or we couldn't connect.
class BlockedError extends Error {}
const MAX_PASTE_CHARS = 40_000;

// ---------------------------------------------------------------------------------------------
// Fetching a page safely: http(s) only, public addresses only, redirects re-checked, size capped.
// ---------------------------------------------------------------------------------------------
function privateIPv4(ip: string) {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) return false;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
}
function privateIPv6(ip: string) {
  const s = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (s === "::" || s === "::1") return true;
  const v4 = s.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) return privateIPv4(v4[1]);
  return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(s);
}
const isIPv4 = (h: string) => /^\d+\.\d+\.\d+\.\d+$/.test(h);
const isIPv6 = (h: string) => h.includes(":");

export async function checkUrl(raw: string): Promise<URL> {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { throw new UserError("That doesn't look like a web address. Paste the full link, starting with https://"); }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new UserError("Only http:// and https:// links can be imported");
  if (u.username || u.password) throw new UserError("Links with a user name or password can't be imported");
  if (u.port && u.port !== "80" && u.port !== "443") throw new UserError("That link uses an unusual port, so it can't be imported");
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".") && !isIPv6(host)) {
    throw new UserError("That link points to a private address");
  }
  if ((isIPv4(host) && privateIPv4(host)) || (isIPv6(host) && privateIPv6(host))) throw new UserError("That link points to a private address");
  if (!isIPv4(host) && !isIPv6(host)) {
    // Resolve the name and refuse private addresses (a public name can point inside a network).
    const addrs: string[] = [];
    for (const type of ["A", "AAAA"] as const) {
      try { addrs.push(...(await Deno.resolveDns(host, type))); } catch { /* no record of this type */ }
    }
    if (addrs.length === 0) throw new UserError("We couldn't find that website. Check the link");
    if (addrs.some((a) => (isIPv4(a) ? privateIPv4(a) : privateIPv6(a)))) throw new UserError("That link points to a private address");
  }
  return u;
}

// For a link the person typed next to pasted text: we never fetch it, so only its shape matters.
async function checkUrlShape(raw: string): Promise<URL> {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { throw new UserError("That link doesn't look right. Paste the full link, starting with https://"); }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new UserError("The link must start with http:// or https://");
  return u;
}

async function readCapped(res: Response, max: number): Promise<Uint8Array> {
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > max) throw new UserError("That page or file is too big to import");
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > max) { await reader.cancel(); throw new UserError("That page or file is too big to import"); }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

const BROWSER_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
// Social sites hand their link previews (title, caption, creator) to the crawler that makes chat
// and social link cards, and often only to it.
const PREVIEW_UA = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";

// GET a public link, following redirects (each one re-checked). Returns the final response, unread.
async function safeGet(raw: string, opts: { ua?: string; accept?: string } = {}) {
  let url = await checkUrl(raw);
  for (let hop = 0; hop < 6; hop++) {
    let res: Response;
    try {
      res = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: {
          // A person asked for this one page, so read it the way their browser would.
          "User-Agent": opts.ua ?? BROWSER_UA,
          "Accept": opts.accept ?? "text/html,application/xhtml+xml,application/xml;q=0.9,application/pdf;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
          ...(opts.ua ? {} : { "Upgrade-Insecure-Requests": "1", "Sec-Fetch-Dest": "document", "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Site": "none", "Sec-Fetch-User": "?1" }),
        },
      });
    } catch {
      throw new BlockedError("unreachable");
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      await res.body?.cancel();
      url = await checkUrl(new URL(res.headers.get("location")!, url).toString());
      continue;
    }
    if ([401, 403, 406, 429, 451, 503].includes(res.status)) {
      await res.body?.cancel();
      throw new BlockedError(String(res.status));
    }
    return { url, res };
  }
  throw new UserError("That link redirects too many times");
}

async function fetchPage(raw: string, opts: { ua?: string } = {}) {
  const { url, res } = await safeGet(raw, opts);
  if (!res.ok) { await res.body?.cancel(); throw new UserError(`That website answered with an error (${res.status}). Check the link`); }
  const type = (res.headers.get("content-type") ?? "").toLowerCase();
  if (type.includes("application/pdf")) return { url, kind: "pdf" as const, bytes: await readCapped(res, MAX_PDF_BYTES) };
  if (type && !type.includes("html") && !type.includes("xml") && !type.startsWith("text/")) {
    await res.body?.cancel();
    throw new UserError("That link isn't a web page or a PDF");
  }
  const bytes = await readCapped(res, MAX_PAGE_BYTES);
  const html = new TextDecoder().decode(bytes);
  // Bot walls often answer 200 with a challenge page instead of the recipe.
  if (!jsonLdRecipe(html) && /cf-browser-verification|challenge-platform|captcha|access denied|are you a robot|enable javascript and cookies/i.test(html.slice(0, 20000))) {
    throw new BlockedError("challenge");
  }
  return { url, kind: "html" as const, html };
}

// Small helpers for the social readers: never throw, just return null when a platform says no.
async function getText(raw: string, opts: { ua?: string; accept?: string } = {}): Promise<{ url: URL; text: string } | null> {
  try {
    const { url, res } = await safeGet(raw, opts);
    if (!res.ok) { await res.body?.cancel(); return null; }
    return { url, text: new TextDecoder().decode(await readCapped(res, MAX_PAGE_BYTES)) };
  } catch (e) {
    console.log("social read failed", raw.slice(0, 80), e instanceof Error ? e.message : e);
    return null;
  }
}
async function getJson(raw: string): Promise<any> {
  const r = await getText(raw, { accept: "application/json" });
  try { return r ? JSON.parse(r.text) : null; } catch { return null; }
}
// Where a short link (vm.tiktok.com, pin.it, fb.watch) ends up, without reading the page.
async function finalUrl(raw: string): Promise<URL> {
  try {
    const { url, res } = await safeGet(raw, { ua: PREVIEW_UA });
    await res.body?.cancel();
    return url;
  } catch { return new URL(raw); }
}

// ---------------------------------------------------------------------------------------------
// Reading the page: schema.org Recipe JSON-LD first, otherwise the visible text.
// ---------------------------------------------------------------------------------------------
const decodeEntities = (s: string) => s
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&frac12;/g, "½").replace(/&frac14;/g, "¼").replace(/&frac34;/g, "¾");
const clean = (s: unknown) => typeof s === "string" ? decodeEntities(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim() : "";

function meta(html: string, key: string) {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, "i");
  const tag = html.match(re)?.[0];
  return tag ? clean(tag.match(/content=["']([^"']*)["']/i)?.[1] ?? "") : "";
}

function hasType(node: any, t: string) {
  const ty = node?.["@type"];
  return Array.isArray(ty) ? ty.some((x) => String(x).toLowerCase() === t) : String(ty ?? "").toLowerCase() === t;
}
function findRecipe(node: any, depth = 0): any {
  if (!node || typeof node !== "object" || depth > 6) return null;
  if (Array.isArray(node)) { for (const n of node) { const r = findRecipe(n, depth + 1); if (r) return r; } return null; }
  if (hasType(node, "recipe")) return node;
  for (const k of ["@graph", "mainEntity", "mainEntityOfPage", "itemListElement", "item"]) {
    const r = findRecipe(node[k], depth + 1);
    if (r) return r;
  }
  return null;
}
export function jsonLdRecipe(html: string) {
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const r = findRecipe(JSON.parse(m[1].trim()));
      if (r) return r;
    } catch { /* broken JSON-LD block: skip it */ }
  }
  return null;
}
const nameOf = (x: any): string => Array.isArray(x) ? x.map(nameOf).filter(Boolean).join(", ") : typeof x === "string" ? clean(x) : clean(x?.name);

function flattenSteps(x: any, out: string[] = []): string[] {
  if (!x) return out;
  if (typeof x === "string") {
    const t = clean(x);
    // Some sites put every step in one string separated by line breaks or numbers.
    t.split(/\s*(?:\n+|(?<=\.)\s+(?=\d+\.\s))\s*/).map((s) => s.replace(/^\d+\.\s*/, "").trim()).filter(Boolean).forEach((s) => out.push(s));
  } else if (Array.isArray(x)) x.forEach((y) => flattenSteps(y, out));
  else if (hasType(x, "howtosection")) {
    if (x.name) out.push(`${clean(x.name)}:`);
    flattenSteps(x.itemListElement, out);
  } else if (x.text || x.name) out.push(clean(x.text ?? x.name));
  return out;
}

// Only the parts of the JSON-LD that make up the recipe; keeps the model input small and exact.
export function compactRecipe(r: any) {
  return {
    name: clean(r.name), description: clean(r.description), author: nameOf(r.author), publisher: nameOf(r.publisher),
    recipeYield: Array.isArray(r.recipeYield) ? r.recipeYield.map(String) : r.recipeYield ?? null,
    prepTime: r.prepTime ?? null, cookTime: r.cookTime ?? null, totalTime: r.totalTime ?? null,
    recipeCategory: r.recipeCategory ?? null, recipeCuisine: r.recipeCuisine ?? null, keywords: r.keywords ?? null,
    recipeIngredient: (Array.isArray(r.recipeIngredient) ? r.recipeIngredient : r.ingredients ?? []).map(clean).filter(Boolean),
    recipeInstructions: flattenSteps(r.recipeInstructions),
    nutrition: r.nutrition ? Object.fromEntries(Object.entries(r.nutrition).filter(([k]) => !k.startsWith("@")).map(([k, v]) => [k, clean(String(v))])) : null,
  };
}

export function pageText(html: string) {
  const body = html
    .replace(/<(script|style|noscript|svg|iframe|form|nav|header|footer|aside)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(br|\/p|\/li|\/h\d|\/div|\/tr)[^>]*>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(body).replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim().slice(0, MAX_TEXT_CHARS);
}

// ---------------------------------------------------------------------------------------------
// Claude: turn recipe data, page text or a PDF into the editor's shape.
// ---------------------------------------------------------------------------------------------
const nullable = (type: string) => ({ anyOf: [{ type }, { type: "null" }] });
function draftSchema(cuisines: string[]) {
  return {
    type: "object", additionalProperties: false,
    required: ["found", "title", "description", "meal_type", "servings", "prep", "cook", "rest", "overnight", "skill", "cuisine",
      "ingredients", "steps", "author", "source_name", "warnings"],
    properties: {
      found: { type: "boolean" },
      title: { type: "string" },
      description: nullable("string"),
      meal_type: { type: "string", enum: ["breakfast", "lunch", "dinner", "snack"] },
      servings: nullable("integer"),
      prep: nullable("integer"), cook: nullable("integer"), rest: nullable("integer"),
      overnight: { type: "boolean" },
      skill: { type: "string", enum: ["beginner", "easy", "intermediate", "advanced"] },
      cuisine: { type: "string", enum: ["", ...cuisines] },
      ingredients: {
        type: "array",
        items: {
          type: "object", additionalProperties: false, required: ["name", "quantity", "note", "optional"],
          properties: { name: { type: "string" }, quantity: nullable("string"), note: nullable("string"), optional: { type: "boolean" } },
        },
      },
      steps: {
        type: "array",
        items: { type: "object", additionalProperties: false, required: ["text", "timer"], properties: { text: { type: "string" }, timer: nullable("integer") } },
      },
      author: nullable("string"),
      source_name: nullable("string"),
      warnings: { type: "array", items: { type: "string" } },
    },
  };
}

const SYSTEM = `You copy one recipe into a structured form for a person's private recipe box. Transcribe what the source says; never invent ingredients, amounts, steps or times that aren't there.
Rules:
- found: false if the source has no recipe (then leave lists empty).
- Ingredient "name": a short lowercase grocery name a shop would use, singular or plural as usually sold ("yellow onions", "eggs", "all-purpose flour", "chicken thighs", "kosher salt"). Put preparation and extra detail in "note" ("finely diced", "room temperature", "plus more for dusting"). Mark ingredients the source calls optional or "for serving, if you like" as optional.
- "quantity": amount and unit in US kitchen measures, like "1 1/2 cups", "2 tbsp", "1 tsp", "8 oz", "1 lb", "3 cloves", "1 can", "2" (a count) or "to taste". Use fractions, not decimals. When the source uses metric, convert to the nearest sensible US measure and put the original in the note (e.g. note "200 g"). null when there is no amount.
- One ingredient per line; "salt and pepper" becomes two lines. Skip sub-headings but keep every ingredient under them.
- "steps": one entry per instruction in the source's order, wording kept close to the source. Keep a section heading as its own short step ending with a colon only if the recipe has several components. "timer" is the minutes that step waits or cooks, when it says so; otherwise null.
- Times in whole minutes: prep (hands-on preparation), cook (on the heat or in the oven), rest (rising, marinating, chilling, cooling). overnight true if it must sit overnight. Leave unknown times null.
- meal_type: the best fit of breakfast, lunch, dinner or snack (desserts, baking, drinks and sides go under snack unless clearly a meal).
- skill: beginner, easy, intermediate or advanced from the techniques used.
- cuisine: one of the allowed slugs only when clear, otherwise "".
- description: one or two sentences from the source's own summary if it has one, else null.
- author: the recipe's author or chef as credited in the source, else null. source_name: the website, magazine, book or brand it comes from, else null.
- warnings: short notes for the person to check, e.g. "Amounts were in grams and were converted", "Some steps were cut off in the PDF". Empty if none.`;

async function createMessage(client: Anthropic, params: Record<string, unknown>): Promise<any> {
  try {
    const res: any = await client.beta.messages.create({ ...params, model: MODEL } as any);
    if (res.stop_reason !== "refusal") return res;
    console.log("small model declined, retrying on the backup model");
  } catch (e) {
    console.error("small model failed, retrying on the backup model", e);
  }
  return await client.beta.messages.create({
    ...params, model: BACKUP_MODEL, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
  } as any);
}

async function askClaude(content: Anthropic.ContentBlockParam[], schema: object) {
  const client = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
  const res = await createMessage(client, {
    max_tokens: 16000,
    output_config: { effort: "low", format: { type: "json_schema", schema } },
    system: SYSTEM,
    messages: [{ role: "user", content }],
  });
  if (res.stop_reason === "refusal") throw new UserError("We couldn't read a recipe from that.");
  const text = res.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
  return JSON.parse(text);
}

// When a site won't serve us, Claude's web fetch tool reads the page and writes the recipe out as
// plain text, which then goes through askClaude like any page text. Returns "" if it can't.
async function readViaWebFetch(url: string): Promise<string> {
  const client = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
  const tools = [{ type: "web_fetch_20260318", name: "web_fetch", max_uses: 2, max_content_tokens: 60000 }];
  const messages: any[] = [{
    role: "user",
    content: `Open ${url} with the web_fetch tool. Then write out the recipe on that page as plain text for the person who asked to save it: the title, the author and site if shown, servings, prep and cook times, every ingredient line as written, and every step in order. Leave out ads, comments and stories. If the page can't be opened or has no recipe, reply with exactly NO_RECIPE.`,
  }];
  let container: string | undefined;
  for (let turn = 0; turn < 4; turn++) {
    const res: any = await createMessage(client, {
      max_tokens: 16000,
      output_config: { effort: "low" },
      tools,
      messages,
      ...(container ? { container } : {}),
    });
    if (res.container?.id) container = res.container.id;
    if (res.stop_reason === "pause_turn") { messages.push({ role: "assistant", content: res.content }); continue; }
    if (res.stop_reason === "refusal") return "";
    const text = res.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("").trim();
    return !text || /NO_RECIPE/.test(text) ? "" : text.slice(0, MAX_PASTE_CHARS);
  }
  return "";
}

// ---------------------------------------------------------------------------------------------
// Without the AI: a plain mapping of schema.org Recipe data, so a well-marked page still imports.
// ---------------------------------------------------------------------------------------------
export function isoMinutes(d: unknown): number | null {
  const m = typeof d === "string" ? d.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/i) : null;
  if (!m) return null;
  const v = Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return v > 0 ? v : null;
}
const UNIT_WORDS: Record<string, string> = {
  teaspoon: "tsp", teaspoons: "tsp", tsp: "tsp", "tsp.": "tsp", t: "tsp",
  tablespoon: "tbsp", tablespoons: "tbsp", tbsp: "tbsp", "tbsp.": "tbsp", tbs: "tbsp", T: "tbsp",
  cup: "cup", cups: "cups", c: "cup", ounce: "oz", ounces: "oz", oz: "oz", "oz.": "oz", pound: "lb", pounds: "lb", lb: "lb", lbs: "lb", "lb.": "lb",
  clove: "clove", cloves: "cloves", can: "can", cans: "cans", pinch: "pinch", bunch: "bunch", stick: "stick", sticks: "sticks",
  pint: "pint", pints: "pints", quart: "quart", quarts: "quarts", package: "package", packages: "packages", slice: "slice", slices: "slices",
};
export function splitIngredient(line: string) {
  const s = line.replace(/\s+/g, " ").trim();
  const m = s.match(/^((?:\d+\s+)?\d+(?:[./]\d+)?|[½⅓⅔¼¾⅛]|\d+\s*[½⅓⅔¼¾⅛])(?:\s*(?:-|to)\s*\d+(?:[./]\d+)?)?\s+(\S+)?\s*(.*)$/);
  if (!m) return { name: s.replace(/\(.*?\)/g, "").trim().toLowerCase().slice(0, 80), quantity: null, note: null, optional: /optional/i.test(s) };
  const unit = m[2] && (UNIT_WORDS[m[2]] ?? UNIT_WORDS[m[2].toLowerCase()]);
  const rest = (unit ? m[3] : `${m[2] ?? ""} ${m[3]}`).trim();
  const [name, ...noteParts] = rest.split(/,\s*/);
  return {
    name: name.replace(/\(.*?\)/g, "").trim().toLowerCase().slice(0, 80),
    quantity: unit ? `${m[1]} ${unit}` : m[1],
    note: noteParts.join(", ") || null,
    optional: /optional/i.test(s),
  };
}
export function mapWithoutAI(c: ReturnType<typeof compactRecipe>) {
  const servings = Number(String(Array.isArray(c.recipeYield) ? c.recipeYield[0] : c.recipeYield ?? "").match(/\d+/)?.[0] ?? NaN);
  const prep = isoMinutes(c.prepTime), cook = isoMinutes(c.cookTime), total = isoMinutes(c.totalTime);
  return {
    found: c.recipeIngredient.length > 0, title: c.name, description: c.description || null, meal_type: "dinner",
    servings: Number.isFinite(servings) && servings > 0 && servings <= 50 ? servings : null,
    prep: prep ?? (cook == null ? total : null), cook, rest: null, overnight: false, skill: "easy", cuisine: "",
    ingredients: (c.recipeIngredient as string[]).map((l) => splitIngredient(l)).filter((i) => i.name),
    steps: c.recipeInstructions.map((t: string) => ({ text: t, timer: null })),
    author: c.author || null, source_name: c.publisher || null,
    warnings: ["Read straight from the page without tidying. Check the ingredient names and amounts."],
  };
}

// ---------------------------------------------------------------------------------------------
// The draft the editor loads (RecipePayload in web/src/components/RecipeEditor.tsx)
// ---------------------------------------------------------------------------------------------
const clampInt = (v: unknown, lo: number, hi: number) => {
  const n = typeof v === "number" ? Math.round(v) : NaN;
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};
export function toPayload(d: any) {
  const seen = new Set<string>();
  return {
    title: String(d.title ?? "").slice(0, 120), description: d.description ? String(d.description).slice(0, 600) : null,
    meal_type: ["breakfast", "lunch", "dinner", "snack"].includes(d.meal_type) ? d.meal_type : "dinner",
    servings: clampInt(d.servings, 1, 50) ?? 4,
    prep: clampInt(d.prep, 0, 2880), cook: clampInt(d.cook, 0, 2880), rest: clampInt(d.rest, 0, 4320), active: null,
    overnight: !!d.overnight, skill: d.skill ?? "easy", cuisine: d.cuisine || null, cost: null,
    freezer: false, make_ahead: false, keeps_days: null, storage: null, allergy_note: null,
    categories: [], stages: ["adult_18_64"], diets: [], methods: [], equipment: [], extra_allergens: [],
    ingredients: (d.ingredients ?? [])
      .map((i: any) => ({ name: String(i.name ?? "").trim().toLowerCase().slice(0, 80), quantity: i.quantity ? String(i.quantity).slice(0, 40) : null,
        note: i.note ? String(i.note).slice(0, 120) : null, optional: !!i.optional }))
      .filter((i: any) => i.name && !seen.has(i.name) && seen.add(i.name))
      .slice(0, 60),
    steps: (d.steps ?? []).map((s: any) => ({ text: String(s.text ?? "").trim().slice(0, 1000), timer: clampInt(s.timer, 1, 2880) }))
      .filter((s: any) => s.text).slice(0, 40),
    nutrition: null, infant: null,
  };
}

function bytesToBase64(bytes: Uint8Array) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}
const isPdf = (b: Uint8Array) => b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; // %PDF

// ---------------------------------------------------------------------------------------------
// Social media posts
// ---------------------------------------------------------------------------------------------
type Social = SocialPost & { links: string[]; tracks: { baseUrl: string; languageCode: string; kind?: string }[] };

async function readSocial(platform: Platform, u: URL): Promise<Social> {
  const post: Social = { platform, url: u.toString(), title: null, caption: "", creator: null, handle: null, links: [], tracks: [] };
  if (platform === "YouTube") {
    const id = youtubeId(u);
    if (!id) throw new UserError("Paste the link to one YouTube video, not a channel or playlist");
    post.url = `https://www.youtube.com/watch?v=${id}`;
    const page = await getText(`${post.url}&hl=en`);
    const yt = page ? parseYouTubePage(page.text) : null;
    if (yt) Object.assign(post, { title: yt.title, caption: yt.caption, creator: yt.creator, tracks: yt.tracks });
    else {
      const o = await getJson(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(post.url)}`);
      if (o) Object.assign(post, { title: o.title ?? null, creator: o.author_name ?? null });
    }
  } else if (platform === "TikTok") {
    let url = u;
    if (/^(vm|vt)\./i.test(u.hostname) || /^\/t\//.test(u.pathname)) url = await finalUrl(u.toString());
    url.search = "";
    post.url = url.toString();
    const o = await getJson(`https://www.tiktok.com/oembed?url=${encodeURIComponent(post.url)}`);
    if (o) {
      Object.assign(post, { caption: o.title ?? "", creator: o.author_name ?? null, handle: o.author_unique_id ?? url.pathname.match(/@([^/]+)/)?.[1] ?? null });
    } else {
      const page = await getText(post.url, { ua: PREVIEW_UA });
      if (page) { const og = parseOgPost(page.text); post.caption = og.caption; }
      post.handle = url.pathname.match(/@([^/]+)/)?.[1] ?? null;
    }
  } else if (platform === "Instagram") {
    u.search = ""; u.hash = "";
    post.url = u.toString();
    for (const ua of [PREVIEW_UA, undefined]) {
      const page = await getText(post.url, { ua });
      const ig = page ? parseInstagramMeta(page.text) : null;
      if (ig?.caption) { Object.assign(post, ig); break; }
    }
  } else {
    // Facebook and Pinterest: the link preview's description, and for a pin the site it was saved from.
    const url = /^(pin\.it|fb\.watch)$/i.test(u.hostname.replace(/^www\./, "")) ? await finalUrl(u.toString()) : u;
    post.url = url.toString();
    const page = await getText(post.url, { ua: PREVIEW_UA });
    if (page) {
      const og = parseOgPost(page.text);
      post.title = og.title; post.caption = og.caption;
      if (og.seeAlso) post.links.push(og.seeAlso);
    }
  }
  post.caption = post.caption.slice(0, MAX_PASTE_CHARS);
  post.links = [...new Set([...post.links, ...recipeLinks(post.caption)])].slice(0, 3);
  return post;
}

// A YouTube video's spoken words, when it has a caption track we can read. "" otherwise.
async function youtubeTranscript(post: Social): Promise<string> {
  const t = pickTrack(post.tracks);
  if (!t) return "";
  const r = await getText(t.baseUrl.includes("fmt=") ? t.baseUrl : `${t.baseUrl}&fmt=json3`, { accept: "*/*" });
  return r ? captionText(r.text).slice(0, MAX_TEXT_CHARS) : "";
}

const SOCIAL_NOTE = "This is a social media post. Captions often list ingredients without amounts, skip steps, or mix in a story: " +
  "copy what is there, never fill gaps from your own knowledge, and add a warning for each thing that is missing (amounts, times, a step). " +
  "Ignore hashtags, emojis, discount codes, music credits and requests to like or follow.";

async function importSocial(platform: Platform, u: URL, schema: object, hasAI: boolean) {
  if (!hasAI) throw new UserError("Reading social media posts needs the AI, which isn't set up yet");
  const post = await readSocial(platform, u);
  const credit = creditFor(post);
  const who = post.handle ? `@${post.handle}` : post.creator ?? "the creator";
  const intro = `${platform} post by ${who}${post.title ? `, titled "${post.title}"` : ""} (${post.url}).`;
  const fromCaption = async () => {
    const d = await askClaude([{ type: "text", text: `${intro} ${SOCIAL_NOTE}\n\n${platform === "YouTube" ? "Video description" : "Caption"}:\n${post.caption}` }], schema);
    return d?.found && d.ingredients?.length && d.steps?.length ? d : null;
  };
  const done = (draft: any, source: { url: string; name: string | null; author: string | null }, warnings: string[]) =>
    ({ draft, source, warnings, method: "social" as const });

  // 1. The recipe is written out in the caption or description.
  if (looksLikeRecipe(post.caption)) {
    const d = await fromCaption();
    if (d) return done(d, { url: post.url, name: credit.name, author: d.author || credit.author }, []);
  }
  // 2. The caption links to the full recipe on the creator's own site.
  for (const link of post.links.slice(0, 2)) {
    try {
      const page = await fetchPage(link);
      if (page.kind !== "html") continue;
      const ld = jsonLdRecipe(page.html);
      if (!ld) continue;
      const c = compactRecipe(ld);
      let d: any;
      try { d = await askClaude([{ type: "text", text: `Recipe data from ${page.url.hostname} (schema.org JSON-LD):\n${JSON.stringify(c)}` }], schema); }
      catch (e) { console.error("AI tidy failed, using the page data as is", e); d = mapWithoutAI(c); }
      if (!d?.found || !d.ingredients?.length) continue;
      const site = meta(page.html, "og:site_name") || page.url.hostname.replace(/^www\./, "");
      return done(d, { url: page.url.toString(), name: site, author: d.author || c.author || credit.author },
        [`The full recipe was on ${site}, linked from the ${platform} post.`]);
    } catch (e) {
      console.log("linked recipe page unreadable", link.slice(0, 80), e instanceof Error ? e.message : e);
    }
  }
  // 3. A YouTube video that says the recipe out loud.
  if (platform === "YouTube") {
    const spoken = await youtubeTranscript(post);
    if (spoken.length > 200) {
      const d = await askClaude([{ type: "text", text: `${intro} ${SOCIAL_NOTE} The recipe is spoken in the video, so here are its description and its captions (what is said, with no punctuation and possible mistakes). Amounts said out loud count.\n\nDescription:\n${post.caption}\n\nCaptions:\n${spoken}` }], schema);
      if (d?.found && d.ingredients?.length && d.steps?.length) {
        return done(d, { url: post.url, name: credit.name, author: d.author || credit.author },
          ["Read from what's said in the video, so check the amounts and steps against it."]);
      }
    }
  }
  // 4. A short caption that might still hold a simple recipe.
  if (post.caption.length > 60 && !looksLikeRecipe(post.caption)) {
    const d = await fromCaption();
    if (d) return done(d, { url: post.url, name: credit.name, author: d.author || credit.author }, []);
  }
  if (!post.caption && !post.title) {
    throw new UserError(`${platform} didn't let us read that post. Open it in the app, copy the caption, and use "Paste". If the recipe is only in the video, take screenshots and use "Photos"`,
      platform === "Instagram" || platform === "Facebook" ? "text" : "photos");
  }
  throw new UserError(`That ${platform} post doesn't have the recipe written in its ${platform === "YouTube" ? "description" : "caption"}${post.links.length ? " or the link in it" : ""}. If the recipe is shown in the video, take screenshots of it and use "Photos", or type it into "Paste"`, "photos");
}

// Photos: "image/jpeg" etc. as base64, checked for type and size.
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
function checkPhotos(raw: unknown): { media_type: string; data: string }[] {
  const list = Array.isArray(raw) ? raw : [];
  if (list.length === 0) throw new UserError("Add a photo of the recipe");
  if (list.length > MAX_PHOTOS) throw new UserError(`That's a lot of pages. Import up to ${MAX_PHOTOS} photos at a time`);
  let total = 0;
  return list.map((p: any) => {
    const media_type = String(p?.media_type ?? "");
    const data = String(p?.data ?? "");
    if (!PHOTO_TYPES.includes(media_type)) throw new UserError("Photos need to be JPEG, PNG or WebP");
    const bytes = Math.floor(data.length * 3 / 4);
    if (!data || !/^[A-Za-z0-9+/]+=*$/.test(data.slice(-200))) throw new UserError("We couldn't read one of the photos");
    if (bytes > MAX_PHOTO_BYTES) throw new UserError("One of the photos is too big. Try a smaller one");
    total += bytes;
    if (total > MAX_PHOTOS_BYTES) throw new UserError("Those photos are too big together. Try fewer pages");
    return { media_type, data };
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user || user.is_anonymous) return json({ error: "Please sign in with an account." }, 401);
    const hasAI = !!Deno.env.get("ANTHROPIC_API_KEY");

    const body = await req.json();
    const { data: cuisineRows } = await supabase.from("cuisines").select("slug");
    const schema = draftSchema((cuisineRows ?? []).map((c: { slug: string }) => c.slug));
    const warnings: string[] = [];
    let draft: any;
    let source = { url: null as string | null, name: null as string | null, author: null as string | null };
    let method: "recipe-data" | "page-text" | "pdf" | "social" | "photos" = "page-text";

    const readPdf = async (bytes: Uint8Array, label: string) => {
      if (!isPdf(bytes)) throw new UserError("That file isn't a PDF");
      if (!hasAI) throw new UserError("PDF import needs the AI, which isn't set up yet");
      return await askClaude([
        { type: "document", source: { type: "base64", media_type: "application/pdf", data: bytesToBase64(bytes) } } as any,
        { type: "text", text: `This PDF (${label}) should contain a recipe. Copy the recipe into the form. If it has several recipes, take the first full one and add a warning naming the others.` },
      ], schema);
    };

    const social = body.action === "url" ? (() => {
      try { return socialPlatform(new URL(String(body.url ?? "").trim())); } catch { return null; }
    })() : null;

    if (social) {
      const u = await checkUrl(String(body.url ?? ""));
      const r = await importSocial(social, u, schema, hasAI);
      draft = r.draft; source = r.source; method = r.method; warnings.push(...r.warnings);
    } else if (body.action === "url") {
      let page: Awaited<ReturnType<typeof fetchPage>> | null = null;
      try {
        page = await fetchPage(String(body.url ?? ""));
      } catch (e) {
        if (!(e instanceof BlockedError)) throw e;
        console.log("site refused the direct read", e.message);
      }
      if (!page) {
        // The site turned us away: try Claude's web fetch, which the link already passed checkUrl for.
        const url = (await checkUrl(String(body.url ?? ""))).toString();
        source.url = url;
        source.name = new URL(url).hostname.replace(/^www\./, "");
        const text = hasAI ? await readViaWebFetch(url).catch((e) => { console.error("web fetch failed", e); return ""; }) : "";
        if (!text) {
          throw new UserError("That website doesn't let apps read its pages. Copy the recipe from the page and use \"Paste\", or save the page as a PDF and import that");
        }
        method = "page-text";
        draft = await askClaude([{ type: "text", text: `Recipe from ${url}, as read from the page:\n\n${text}` }], schema);
        if (draft.source_name) source.name = draft.source_name;
        warnings.push("This site blocks apps, so the recipe was read another way. Check it against the original.");
      } else if (page.kind === "pdf") {
        source.url = page.url.toString();
        method = "pdf";
        draft = await readPdf(page.bytes, page.url.pathname.split("/").pop() || "linked file");
      } else {
        source.url = page.url.toString();
        const site = meta(page.html, "og:site_name") || page.url.hostname.replace(/^www\./, "");
        source.name = site;
        const ld = jsonLdRecipe(page.html);
        if (ld) {
          method = "recipe-data";
          const c = compactRecipe(ld);
          if (hasAI) {
            try {
              draft = await askClaude([{ type: "text", text: `Recipe data from ${page.url.hostname} (schema.org JSON-LD):\n${JSON.stringify(c)}` }], schema);
            } catch (e) {
              console.error("AI tidy failed, using the page data as is", e);
              draft = mapWithoutAI(c);
            }
          } else draft = mapWithoutAI(c);
          draft.author = draft.author || c.author || null;
        } else {
          method = "page-text";
          if (!hasAI) throw new UserError("That page doesn't mark up its recipe, and reading it needs the AI, which isn't set up yet");
          const title = clean(page.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
          draft = await askClaude([{ type: "text", text: `Web page from ${page.url.hostname}, title "${title}". Its text:\n\n${pageText(page.html)}` }], schema);
          warnings.push("This page has no recipe markup, so the AI read the page text. Check it closely.");
        }
        // The site name from the page beats the model's guess.
        if (draft.source_name && !meta(page.html, "og:site_name")) source.name = draft.source_name;
      }
    } else if (body.action === "text") {
      const text = String(body.text ?? "").trim();
      if (text.length < 40) throw new UserError("Paste the whole recipe: the ingredients and the steps");
      if (text.length > MAX_PASTE_CHARS) throw new UserError("That's too much text. Paste just the recipe");
      if (!hasAI) throw new UserError("Reading pasted text needs the AI, which isn't set up yet");
      if (body.url) source.url = (await checkUrlShape(String(body.url))).toString();
      method = "page-text";
      const pastedFrom = source.url ? socialPlatform(new URL(source.url)) : null;
      draft = await askClaude([{ type: "text", text: `Recipe text the person pasted${source.url ? ` (copied from ${source.url})` : ""}. If it's a social media caption: ${SOCIAL_NOTE}\n\n${text}` }], schema);
      source.name = pastedFrom ?? (draft.source_name || (source.url ? new URL(source.url).hostname.replace(/^www\./, "") : null));
    } else if (body.action === "pdf") {
      const b64 = String(body.pdf_base64 ?? "");
      if (!b64) throw new UserError("Pick a PDF to import");
      if (b64.length > Math.ceil(MAX_PDF_BYTES / 3) * 4 + 4) throw new UserError("That PDF is too big. Try one under 8 MB");
      let bytes: Uint8Array;
      try { bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)); } catch { throw new UserError("We couldn't read that file"); }
      const fileName = String(body.file_name ?? "recipe.pdf").replace(/[\r\n]/g, " ").slice(0, 120);
      method = "pdf";
      draft = await readPdf(bytes, fileName);
      source.name = draft.source_name || fileName;
    } else if (body.action === "photos") {
      const photos = checkPhotos(body.photos);
      if (!hasAI) throw new UserError("Reading photos needs the AI, which isn't set up yet");
      const book = typeof body.book === "string" ? body.book.replace(/\s+/g, " ").trim().slice(0, 120) : "";
      const bookAuthor = typeof body.author === "string" ? body.author.replace(/\s+/g, " ").trim().slice(0, 120) : "";
      method = "photos";
      draft = await askClaude([
        ...photos.map((p) => ({ type: "image", source: { type: "base64", media_type: p.media_type, data: p.data } }) as any),
        { type: "text", text: `${photos.length === 1 ? "This photo shows" : `These ${photos.length} photos, in order, show`} a recipe: pages of a cookbook or magazine, a recipe card (maybe handwritten), or screenshots of a post or video. ` +
          "Copy the recipe into the form, reading across all the photos (a recipe often runs onto the next page). " +
          "Pages can be curved, at an angle or partly in shadow: read carefully, and add a warning for any word or amount you can't make out instead of guessing. " +
          "If the photos show more than one recipe, take the one with the most of it shown and add a warning naming the others. " +
          "source_name: the book or magazine title if a page shows it (a running header or footer), else null. author: the recipe's or book's author if shown, else null." +
          (book ? ` The person says it's from "${book}"${bookAuthor ? ` by ${bookAuthor}` : ""}.` : bookAuthor ? ` The person says it's by ${bookAuthor}.` : "") },
      ], schema);
      source.name = book || draft.source_name || null;
      source.author = bookAuthor || null;
    } else {
      return json({ error: "Unknown action" }, 400);
    }

    if (!draft?.found || !(draft.ingredients?.length) || !(draft.steps?.length)) {
      throw new UserError(method === "pdf"
        ? "We couldn't find a recipe in that PDF. If it's a scan or photo, the text may be too hard to read"
        : method === "photos"
        ? "We couldn't read a recipe in those photos. Try again in good light, straight on, with the whole page in the frame"
        : "We couldn't find a recipe on that page. If the recipe is there, copy it and use \"Paste\", or save the page as a PDF");
    }
    if (!source.author) source.author = draft.author ? String(draft.author).slice(0, 120) : null;
    source.name = source.name ? String(source.name).slice(0, 120) : null;
    return json({ recipe: toPayload(draft), source, method, warnings: [...warnings, ...(draft.warnings ?? [])].slice(0, 6) });
  } catch (e) {
    if (e instanceof UserError) return json({ error: e.message, ...(e.next ? { next: e.next } : {}) }, 422);
    console.error(e);
    return json({ error: "Import failed. Try again, or import the recipe as a PDF." }, 500);
  }
});
