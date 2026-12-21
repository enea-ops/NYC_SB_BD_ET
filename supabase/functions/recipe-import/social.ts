// Social media posts: YouTube, TikTok, Instagram, Facebook, Pinterest.
//
// Recipes on social media live in the post's caption, the video description, the spoken words
// (captions), or on the creator's own site linked from the post. These helpers work out which
// platform a link is, and pull the caption, creator and any outside links out of what each
// platform will hand an app. Nothing here fetches: index.ts does that through its safe fetch.

export type Platform = "YouTube" | "TikTok" | "Instagram" | "Facebook" | "Pinterest";

export interface SocialPost {
  platform: Platform;
  url: string;              // the post, as we'll credit it
  title: string | null;     // video title, if the platform has one
  caption: string;          // caption or description text ("" if we couldn't read it)
  creator: string | null;   // channel or account name
  handle: string | null;    // @handle where we know it
}

const host = (u: URL) => u.hostname.toLowerCase().replace(/^(www|m|mobile|vm|vt|music)\./, "");

export function socialPlatform(u: URL): Platform | null {
  const h = host(u);
  if (h === "youtube.com" || h === "youtu.be" || h === "youtube-nocookie.com") return "YouTube";
  if (h === "tiktok.com" || h.endsWith(".tiktok.com")) return "TikTok";
  if (h === "instagram.com" || h === "instagr.am") return "Instagram";
  if (h === "facebook.com" || h === "fb.watch" || h === "fb.com") return "Facebook";
  if (h === "pinterest.com" || /^pinterest\.[a-z.]+$/.test(h) || h === "pin.it") return "Pinterest";
  return null;
}

// Hosts whose pages never hold the recipe itself: other social sites and link-in-bio pages.
const NOT_A_RECIPE_SITE = /(^|\.)(youtube\.com|youtu\.be|tiktok\.com|instagram\.com|facebook\.com|fb\.watch|pinterest\.[a-z.]+|pin\.it|x\.com|twitter\.com|threads\.net|snapchat\.com|amazon\.[a-z.]+|amzn\.to|linktr\.ee|beacons\.ai|stan\.store|ltk\.app|liketoknow\.it|shopltk\.com|spotify\.com|apple\.com|patreon\.com|bit\.ly)$/i;

// The YouTube video id from any of its link shapes, or null.
export function youtubeId(u: URL): string | null {
  const h = host(u);
  let id: string | null = null;
  if (h === "youtu.be") id = u.pathname.split("/")[1] ?? null;
  else if (u.searchParams.get("v")) id = u.searchParams.get("v");
  else {
    const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/);
    id = m?.[1] ?? null;
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

// Pull a JSON object that starts at `var NAME = {` (or `NAME = {`) out of a page's scripts.
export function extractJsonVar(html: string, name: string): any {
  const at = html.search(new RegExp(`(?:var\\s+|window\\[["'])${name}(?:["']\\])?\\s*=\\s*\\{`));
  if (at < 0) return null;
  const start = html.indexOf("{", at);
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < html.length && i < start + 3_000_000; i++) {
    const ch = html[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) {
      try { return JSON.parse(html.slice(start, i + 1)); } catch { return null; }
    }
  }
  return null;
}

// YouTube watch page: title, full description and channel from ytInitialPlayerResponse, plus the
// list of caption tracks so the spoken recipe can be read when the description has none.
export function parseYouTubePage(html: string) {
  const player = extractJsonVar(html, "ytInitialPlayerResponse");
  const d = player?.videoDetails;
  const tracks: { baseUrl: string; languageCode: string; kind?: string }[] =
    player?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  if (!d) return null;
  return {
    title: typeof d.title === "string" ? d.title : null,
    caption: typeof d.shortDescription === "string" ? d.shortDescription : "",
    creator: typeof d.author === "string" ? d.author : null,
    tracks: tracks.filter((t) => typeof t?.baseUrl === "string"),
  };
}

// Best caption track: English written by the creator, then English auto-generated, then anything.
export function pickTrack(tracks: { baseUrl: string; languageCode: string; kind?: string }[]) {
  const en = (t: { languageCode: string }) => /^en/i.test(t.languageCode);
  return tracks.find((t) => en(t) && t.kind !== "asr") ?? tracks.find(en) ?? tracks[0] ?? null;
}

// Caption track in YouTube's json3 or XML format -> plain text.
export function captionText(body: string): string {
  const t = body.trim();
  if (t.startsWith("{")) {
    try {
      const j = JSON.parse(t);
      return (j.events ?? []).map((e: any) => (e.segs ?? []).map((s: any) => s.utf8 ?? "").join(""))
        .join(" ").replace(/\s+/g, " ").trim();
    } catch { return ""; }
  }
  return t.replace(/<[^>]+>/g, " ").replace(/&amp;#39;|&#39;/g, "'").replace(/&amp;quot;|&quot;/g, '"')
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
}

const decode = (s: string) => s
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");

export function metaContent(html: string, key: string): string {
  // content can come before or after the property attribute
  const tags = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, "gi")) ?? [];
  for (const tag of tags) {
    const c = tag.match(/content="([^"]*)"/i)?.[1] ?? tag.match(/content='([^']*)'/i)?.[1];
    if (c) return decode(c).trim();
  }
  return "";
}

// Instagram's link preview: og:description is `123 likes, 4 comments - handle on March 1, 2025: "caption"`
// and og:title is `Name on Instagram: "caption"`. Returns the caption and who posted it.
export function parseInstagramMeta(html: string) {
  const desc = metaContent(html, "og:description") || metaContent(html, "description");
  const title = metaContent(html, "og:title");
  let caption = "", handle: string | null = null, creator: string | null = null;
  const m = desc.match(/^[\d.,KMkm]+\s+likes?,\s*[\d.,KMkm]+\s+comments?\s*-\s*([A-Za-z0-9._]+)\s+on\s+[^:]+:\s*["“]?([\s\S]*?)["”]?\.?\s*$/);
  if (m) { handle = m[1]; caption = m[2]; }
  const t = title.match(/^(.*?)\s+(?:\(@([A-Za-z0-9._]+)\)\s+)?on Instagram:?\s*["“]?([\s\S]*?)["”]?\s*$/);
  if (t) {
    creator = t[1] || null;
    handle = handle ?? t[2] ?? null;
    if (t[3] && t[3].length > caption.length) caption = t[3];
  }
  if (!caption && desc && !/^see instagram photos and videos/i.test(desc)) caption = desc;
  return { caption: caption.trim(), creator, handle };
}

// Facebook and Pinterest previews: the description is the caption.
export function parseOgPost(html: string) {
  return {
    title: metaContent(html, "og:title") || null,
    caption: metaContent(html, "og:description") || metaContent(html, "description"),
    seeAlso: metaContent(html, "og:see_also") || metaContent(html, "pinterestapp:source") || null,
  };
}

// Outside links in a caption that might lead to the full recipe (the creator's blog), in order.
export function recipeLinks(text: string, max = 3): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/\bhttps?:\/\/[^\s<>"'()]+/gi)) {
    const raw = m[0].replace(/[.,;:!?)\]]+$/, "");
    let u: URL;
    try { u = new URL(raw); } catch { continue; }
    if (NOT_A_RECIPE_SITE.test(u.hostname.toLowerCase().replace(/^www\./, ""))) continue;
    if (!out.includes(u.toString())) out.push(u.toString());
    if (out.length >= max) break;
  }
  return out;
}

// Does this text look like it holds a recipe (amounts and cooking words), rather than just a hook?
export function looksLikeRecipe(text: string): boolean {
  const amounts = (text.match(/\b\d+(?:[./]\d+)?\s*(?:cups?|tbsp|tsp|tablespoons?|teaspoons?|oz|ounces?|lbs?|pounds?|g|grams?|kg|ml|cloves?|cans?)\b|[½⅓⅔¼¾⅛]/gi) ?? []).length;
  return amounts >= 3 || /\bingredients?\b/i.test(text) && text.length > 150;
}

// How a post is credited: "YouTube · Channel" / "TikTok · @handle".
export function creditFor(p: SocialPost) {
  const who = p.handle ? `@${p.handle}` : p.creator;
  return { name: who ? `${p.platform} · ${who}` : p.platform, author: p.creator ?? (p.handle ? `@${p.handle}` : null) };
}
