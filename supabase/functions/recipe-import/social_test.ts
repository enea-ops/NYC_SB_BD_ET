// deno test supabase/functions/recipe-import/social_test.ts
import {
  captionText, creditFor, extractJsonVar, looksLikeRecipe, parseInstagramMeta, parseOgPost, parseYouTubePage, pickTrack,
  recipeLinks, socialPlatform, youtubeId,
} from "./social.ts";

const eq = (a: unknown, b: unknown) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
};

Deno.test("platforms", () => {
  eq(socialPlatform(new URL("https://www.youtube.com/watch?v=dQw4w9WgXcQ")), "YouTube");
  eq(socialPlatform(new URL("https://m.youtube.com/shorts/abc")), "YouTube");
  eq(socialPlatform(new URL("https://youtu.be/dQw4w9WgXcQ")), "YouTube");
  eq(socialPlatform(new URL("https://vm.tiktok.com/ZMabc/")), "TikTok");
  eq(socialPlatform(new URL("https://www.tiktok.com/@cook/video/123")), "TikTok");
  eq(socialPlatform(new URL("https://www.instagram.com/reel/Cabc/")), "Instagram");
  eq(socialPlatform(new URL("https://pin.it/abc")), "Pinterest");
  eq(socialPlatform(new URL("https://www.pinterest.co.uk/pin/1/")), "Pinterest");
  eq(socialPlatform(new URL("https://fb.watch/abc")), "Facebook");
  eq(socialPlatform(new URL("https://www.seriouseats.com/x")), null);
  eq(socialPlatform(new URL("https://notyoutube.com/x")), null);
});

Deno.test("youtube ids", () => {
  eq(youtubeId(new URL("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10")), "dQw4w9WgXcQ");
  eq(youtubeId(new URL("https://youtu.be/dQw4w9WgXcQ?si=x")), "dQw4w9WgXcQ");
  eq(youtubeId(new URL("https://youtube.com/shorts/dQw4w9WgXcQ")), "dQw4w9WgXcQ");
  eq(youtubeId(new URL("https://www.youtube.com/@channel")), null);
});

Deno.test("youtube page", () => {
  const player = { videoDetails: { title: "Easy Chili", author: "Home Cook", shortDescription: "INGREDIENTS\n1 lb beef {not json}\n\"quoted\"" },
    captions: { playerCaptionsTracklistRenderer: { captionTracks: [{ baseUrl: "https://www.youtube.com/api/timedtext?v=1&lang=es", languageCode: "es" }, { baseUrl: "https://www.youtube.com/api/timedtext?v=1&lang=en&kind=asr", languageCode: "en", kind: "asr" }] } } };
  const html = `<html><script nonce="x">var ytInitialPlayerResponse = ${JSON.stringify(player)};var meta = {};</script></html>`;
  const yt = parseYouTubePage(html)!;
  eq(yt.title, "Easy Chili"); eq(yt.creator, "Home Cook"); eq(yt.caption, player.videoDetails.shortDescription);
  eq(pickTrack(yt.tracks)!.languageCode, "en");
  eq(parseYouTubePage("<html>consent</html>"), null);
  eq(extractJsonVar(`window["ytInitialPlayerResponse"] = {"a":"}"};`, "ytInitialPlayerResponse"), { a: "}" });
});

Deno.test("caption tracks", () => {
  eq(captionText(JSON.stringify({ events: [{ segs: [{ utf8: "add two" }] }, { segs: [{ utf8: " cups of " }, { utf8: "flour" }] }, {}] })), "add two cups of flour");
  eq(captionText(`<transcript><text start="0">add 2 tbsp &amp;#39;butter&amp;#39;</text><text>then stir</text></transcript>`), "add 2 tbsp 'butter' then stir");
});

Deno.test("instagram preview", () => {
  const html = `<meta property="og:title" content="Maya Eats (@mayaeats) on Instagram: &quot;Lemon pasta&quot;" />
<meta property="og:description" content="12K likes, 340 comments - mayaeats on March 3, 2025: &quot;Lemon pasta 🍋&#10;Ingredients:&#10;8 oz spaghetti&#10;1 lemon&#10;2 tbsp butter&quot;. " />`;
  const ig = parseInstagramMeta(html);
  eq(ig.handle, "mayaeats"); eq(ig.creator, "Maya Eats");
  if (!ig.caption.startsWith("Lemon pasta") || !ig.caption.includes("8 oz spaghetti")) throw new Error(ig.caption);
  eq(parseInstagramMeta(`<meta property="og:description" content="See Instagram photos and videos from X">`).caption, "");
});

Deno.test("og posts and links", () => {
  const og = parseOgPost(`<meta content="Best soup" property="og:title"><meta property="og:description" content="Recipe here"><meta property="og:see_also" content="https://blog.example.com/soup">`);
  eq(og, { title: "Best soup", caption: "Recipe here", seeAlso: "https://blog.example.com/soup" });
  eq(recipeLinks("Full recipe: https://www.myblog.com/chili/. Shop https://amzn.to/x and https://linktr.ee/me also https://www.instagram.com/me"), ["https://www.myblog.com/chili/"]);
});

Deno.test("recipe-ish text", () => {
  eq(looksLikeRecipe("POV you make the best pasta of your life 😍 #pasta #fyp"), false);
  eq(looksLikeRecipe("2 cups flour, 1 tsp salt, 3 tbsp oil, mix and bake"), true);
  eq(creditFor({ platform: "TikTok", url: "", title: null, caption: "", creator: "Cook", handle: "cook1" }), { name: "TikTok · @cook1", author: "Cook" });
  eq(creditFor({ platform: "YouTube", url: "", title: null, caption: "", creator: null, handle: null }), { name: "YouTube", author: null });
});
