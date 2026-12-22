import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, errMsg, ING_COLS, GUIDE_COLS, type Ingredient, type StorageGuide } from "./supabase";
import { photoChanged } from "./photos";
import Auth, { SetPassword, rememberSignIn } from "./components/Auth";
import type { ShareKind } from "./components/ShareComposer";
import Pantry from "./components/Pantry";
import MarketList from "./components/MarketList";
import RecipeHub, { type RecipeView } from "./components/RecipeHub";
import type { CommunityView } from "./components/Community";
import MealPlan from "./components/MealPlan";
import AIChef from "./components/AIChef";
import Household from "./components/Household";
import Illustration from "./components/Illustrations";
import Community from "./components/Community";
import Events from "./components/Events";
import EatingOut from "./components/EatingOut";
import type { OutDraft } from "./eatingOut";
import Notifications from "./components/Notifications";
import Onboarding from "./components/Onboarding";
import FirstRun from "./components/FirstRun";
import Tour from "./components/Tour";
import ProfileMenu, { type AccountSection, type Me } from "./components/ProfileMenu";
import Account from "./components/Account";
import GuestEvent from "./components/GuestEvent";
import PublicPage, { type PublicView } from "./components/PublicPage";
import { PENDING_PUBLIC_KEY, PENDING_ANSWER_KEY } from "./components/ShareLink";
import { PENDING_INVITE_KEY } from "./social";
import HouseSwitch from "./components/HouseSwitch";
import { ScanMenu, type ScanRequest } from "./components/Scan";
import HomeScreenTip from "./components/HomeScreenTip";
import { refreshPush } from "./alerts";
import { track, noteShownMessage, installedApp } from "./analytics";
import type { HouseholdSummary, Person } from "./household";
import { useCookingProfile, DEFAULT_PROFILE, type CookingProfile } from "./profile";

// Five sections, the same on phone (a bar at the bottom) and desktop (tabs under the header).
// Pages that used to be sections of their own now live inside one: AI chef in Recipes,
// Eating out in Meal plan, Events in Community. Household and your profile are in the avatar menu.
const SECTIONS = [
  { id: "pantry", label: "Pantry", short: "Pantry" },
  { id: "list", label: "Market list", short: "List" },
  { id: "recipes", label: "Recipes", short: "Recipes" },
  { id: "plan", label: "Meal plan", short: "Plan" },
  { id: "social", label: "Community", short: "Community" },
] as const;
type Section = (typeof SECTIONS)[number]["id"];
// Every page has its own address (#/chef, #/events...), so old links and bookmarks keep working.
const PAGES = ["pantry", "list", "recipes", "chef", "plan", "out", "social", "events", "home", "account"] as const;
type Tab = (typeof PAGES)[number];
const TAB_IDS = new Set<string>(PAGES);
const SECTION_OF: Partial<Record<Tab, Section>> = { chef: "recipes", out: "plan", events: "social" };
const sectionOf = (t: Tab): Section | null => (SECTIONS.some((x) => x.id === t) ? (t as Section) : SECTION_OF[t] ?? null);

const ICON: Record<Section, string> = {
  pantry: "M5 3.5h14v17H5z M5 10h14 M9 6.75h2 M9 13.25h2",
  list: "M3.5 6h2.5l2 10.5h9.5l2-7.5H7 M10 20h.01 M16.5 20h.01",
  recipes: "M6 3h9.5L18 5.5V21H6z M9 8h6 M9 12h6 M9 16h4",
  plan: "M4 5.5h16V20H4z M4 10h16 M8 3v4.5 M16 3v4.5",
  social: "M8.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M2.5 20c0-3.5 2.7-6 6-6s6 2.5 6 6 M16 11a2.5 2.5 0 1 0 0-5 M17 14c2.6.4 4.5 2.6 4.5 6",
};
// Each section has its own address (#/list, #/plan...) so the back button, refresh and
// a saved home screen bookmark keep your place instead of dropping you on the Pantry.
const tabFromHash = (): Tab | null => {
  const m = window.location.hash.match(/^#\/([a-z]+)$/);
  return m && TAB_IDS.has(m[1]) ? (m[1] as Tab) : null;
};

export interface Ctx {
  householdId: string;
  version: number;          // bumps on any realtime change in the household
  refresh: () => void;
  toast: (msg: string) => void;
  catalog: Ingredient[];      // shared catalog plus this household's own items
  aliases: Record<string, number>; // other names people type -> catalog ingredient id
  guides: Record<string, StorageGuide>;
  go: (t: Tab) => void;
  cooking: CookingProfile;
  saveCooking: (p: Partial<CookingProfile>) => Promise<unknown>;
  startTour: () => void;
  // Who the next meal is for: set from an event page to find dishes that fit its guests
  cookFor: CookFor;
  setCookFor: (c: CookFor) => void;
  // Open Eating out with a meal-out form already filled in (from a meal plan block)
  logMealOut: (d: OutDraft) => void;
  // Everyone in this household, for the "added by" initials on shared things
  people: Person[];
  households: HouseholdSummary[];
  switchHousehold: (id: string) => Promise<void>;
  reloadHousehold: () => Promise<void>;
  // Open Community with the share form ready for this kind (from Pantry, Meal plan or a cooked recipe)
  share: (k: ShareKind) => void;
  // Open Recipes > Drinks searched to one drink (from a recipe's "Drinks to go with it")
  openDrink: (title: string) => void;
}

export type CookFor = { kind: "anyone" | "me" | "household" } | { kind: "event"; event: string; title: string };

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [householdId, setHouseholdId] = useState<string | null>(null);
  // #/alerts (from alert emails) opens Your profile > Alerts.
  const [tab, setTab] = useState<Tab>(() => tabFromHash() ?? (window.location.hash === "#/alerts" ? "account" : "pantry"));
  const [version, setVersion] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<Ingredient[]>([]);
  const [aliases, setAliases] = useState<Record<string, number>>({});
  const [guides, setGuides] = useState<Record<string, StorageGuide>>({});
  const [live, setLive] = useState(false);
  // Deep links from notifications: a person's profile or an event.
  const [openHandle, setOpenHandle] = useState<string | null>(null);
  const [openEvent, setOpenEvent] = useState<string | null>(null);
  const [openGroup, setOpenGroup] = useState<{ id: string; at: number } | null>(null);
  const [openShare, setOpenShare] = useState<{ kind: ShareKind; at: number } | null>(null);
  const [recipeView, setRecipeView] = useState<RecipeView>("library");
  const [drinkFocus, setDrinkFocus] = useState<{ title: string; at: number } | null>(null);
  const [admin, setAdmin] = useState(false);
  const [communityView, setCommunityView] = useState<CommunityView>("feed");
  const [communityPick, setCommunityPick] = useState<{ name: Exclude<CommunityView, "person">; at: number } | null>(null);
  // True after someone opens a password reset link: they choose a new password before anything else.
  const { profile, save: saveCooking } = useCookingProfile(session?.user.id);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [setupOpen, setSetupOpen] = useState<false | "full" | "quick">(false);
  const [firstRun, setFirstRun] = useState(false);
  const [cookFor, setCookFor] = useState<CookFor | null>(null);
  const [outDraft, setOutDraft] = useState<OutDraft | null>(null);
  const clearOutDraft = useCallback(() => setOutDraft(null), []);
  const [accountSection, setAccountSection] = useState<AccountSection>(() => (window.location.hash === "#/alerts" ? "alerts" : "profile"));
  const [me, setMe] = useState<Me>({ email: null, handle: null, name: null });
  const [meTick, setMeTick] = useState(0);
  const [recovering, setRecovering] = useState(() => /type=recovery/.test(window.location.hash));
  // An emailed event invite (?invite=<token>): a guest page that works without an account.
  const [inviteToken, setInviteToken] = useState(() => new URLSearchParams(window.location.search).get("invite"));
  const [joining, setJoining] = useState<string | null>(null);   // event title while signing up from an invite
  const [pendingInvite, setPendingInvite] = useState(() => localStorage.getItem(PENDING_INVITE_KEY));
  // A public page (?p=<token>): a recipe or event someone shared, readable without an account.
  // "Save to Tote and Table" keeps the token here until there's an account and a kitchen to save into.
  const [publicToken, setPublicToken] = useState(() => new URLSearchParams(window.location.search).get("p"));
  const [pendingPublic, setPendingPublic] = useState(() => localStorage.getItem(PENDING_PUBLIC_KEY));
  const [savingPublic, setSavingPublic] = useState<string | null>(null);   // title, while signing in to save it

  useEffect(() => {
    // Guest (anonymous) access was removed: sign out any guest session left in the browser.
    const accept = (s: Session | null) => {
      if (s?.user.is_anonymous) { supabase.auth.signOut(); return null; }
      if (s?.user.email) rememberSignIn(s.user.email);
      return s;
    };
    supabase.auth.getSession().then(({ data }) => { setSession(accept(data.session)); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      if (e === "PASSWORD_RECOVERY") setRecovering(true);
      setSession(accept(s));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Usage stats: one "app_opened" per load once we know whether someone is signed in
  // (a new day of these is how "came back" is counted), and a page_view per section change.
  const opened = useRef(false);
  useEffect(() => {
    if (!ready || opened.current) return;
    opened.current = true;
    track("app_opened", { signed_in: !!session, installed: installedApp(), invite: !!inviteToken, public_page: !!publicToken });
  }, [ready, session, inviteToken]);
  useEffect(() => {
    if (session && !recovering) track("page_view", tab === "recipes" ? { view: recipeView } : {}, tab);
  }, [tab, recipeView, session?.user.id, recovering]); // eslint-disable-line react-hooks/exhaustive-deps

  // Phones can drop a push subscription after a while: re-save it on each open while signed in.
  useEffect(() => { if (session) refreshPush(); }, [session?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const [households, setHouseholds] = useState<HouseholdSummary[]>([]);
  const [people, setPeople] = useState<Person[]>([]);

  // Which household you're looking at, and the others you belong to. If someone removed
  // you from a household, this moves you to the one you picked before it.
  const loadHousehold = useCallback(async () => {
    const [{ data }, { data: list }] = await Promise.all([supabase.rpc("my_household"), supabase.rpc("my_households")]);
    setHouseholdId(data as string | null);
    setHouseholds((list ?? []) as HouseholdSummary[]);
  }, []);

  useEffect(() => {
    if (!householdId) { setPeople([]); return; }
    supabase.rpc("household_people", { p_household: householdId }).then(({ data }) => setPeople((data ?? []) as Person[]));
  }, [householdId, version]);

  // Coming back to the app: pick up joins, removals and renames made elsewhere.
  useEffect(() => {
    const onShow = () => { if (document.visibilityState === "visible") loadHousehold(); };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [loadHousehold]);

  useEffect(() => {
    if (!session) { setHouseholdId(null); return; }
    loadHousehold();
    // 1,200+ items: past PostgREST's default page size of 1,000, so ask for a range.
    supabase.from("ingredients").select(ING_COLS).order("name").range(0, 4999)
      .then(({ data }) => setCatalog((data ?? []) as Ingredient[]));
  }, [session, loadHousehold, version]);

  useEffect(() => {
    if (!session) return;
    supabase.from("storage_guides").select(GUIDE_COLS)
      .then(({ data }) => setGuides(Object.fromEntries(((data ?? []) as StorageGuide[]).map((g) => [g.slug, g]))));
    supabase.from("ingredient_aliases").select("alias,ingredient_id").range(0, 4999)
      .then(({ data }) => setAliases(Object.fromEntries(((data ?? []) as { alias: string; ingredient_id: number }[]).map((a) => [a.alias, a.ingredient_id]))));
  }, [session]);

  // Supabase Realtime: everyone in the household sees list/pantry/plan changes instantly.
  useEffect(() => {
    if (!householdId) return;
    const filter = `household_id=eq.${householdId}`;
    const bump = () => setVersion((v) => v + 1);
    const ch = supabase.channel(`household-${householdId}`);
    for (const table of ["shopping_items", "pantry_items", "household_item_prefs", "meal_plan", "spots", "meals_out"]) {
      ch.on("postgres_changes", { event: "*", schema: "public", table, filter }, bump);
    }
    // A new recipe photo only touches that recipe's card, so it doesn't reload everything
    ch.on("postgres_changes", { event: "*", schema: "public", table: "recipe_photos", filter }, (p) => {
      const id = ((p.new as { recipe_id?: number })?.recipe_id ?? (p.old as { recipe_id?: number })?.recipe_id);
      if (id) photoChanged(id);
    });
    ch.subscribe((status) => setLive(status === "SUBSCRIBED"));
    return () => { supabase.removeChannel(ch); };
  }, [householdId]);

  // App admins also get the recipe review queue.
  useEffect(() => {
    if (!session) { setAdmin(false); return; }
    supabase.rpc("am_i_admin").then(({ data }) => setAdmin(data === true));
  }, [session]);

  // Who is signed in, for the avatar next to the bell.
  useEffect(() => {
    if (!session) return;
    supabase.from("profiles").select("handle,display_name").eq("user_id", session.user.id).maybeSingle()
      .then(({ data }) => setMe({ email: session.user.email ?? null, handle: data?.handle ?? null, name: data?.display_name ?? null }));
  }, [session, meTick]);

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    noteShownMessage(m);   // an error someone saw is reported, so it can be fixed
    window.clearTimeout((toast as unknown as { t?: number }).t);
    (toast as unknown as { t?: number }).t = window.setTimeout(() => setToastMsg(null), /error|not |could|declined|please|failed/i.test(m) ? 8000 : 3200);
  }, []);

  const clearInvite = useCallback(() => {
    localStorage.removeItem(PENDING_INVITE_KEY); setPendingInvite(null); setInviteToken(null); setJoining(null);
    const u = new URL(window.location.href); u.searchParams.delete("invite"); history.replaceState(null, "", u.pathname + u.search + u.hash);
  }, []);
  const clearPublic = useCallback(() => {
    localStorage.removeItem(PENDING_PUBLIC_KEY); localStorage.removeItem(PENDING_ANSWER_KEY); setPendingPublic(null); setPublicToken(null); setSavingPublic(null);
    const u = new URL(window.location.href); u.searchParams.delete("p"); history.replaceState(null, "", u.pathname + u.search + u.hash);
    document.title = "Tote & Table";
  }, []);
  // Signed in with a kitchen: save what the public page showed, then open where it went.
  const savingNow = useRef(false);
  const savePublic = useCallback(async (token: string) => {
    if (!householdId || savingNow.current) return;
    savingNow.current = true;
    const { data, error } = await supabase.rpc("save_public_link", { p_token: token, p_household: householdId, p_answer: localStorage.getItem(PENDING_ANSWER_KEY) });
    savingNow.current = false;
    if (error) {
      const m = errMsg(error);
      if (/profile/i.test(m)) {
        // Events need a Community handle first; keep the token and try again after.
        setPublicToken(null);
        toast("Pick a handle in Community, then we'll take you back to the event"); setTab("social");
        return;
      }
      toast(m); clearPublic(); return;
    }
    clearPublic();
    const r = data as { kind: "recipe" | "event"; to?: "plan" | "mine"; title?: string; added?: boolean; event?: string; status?: "in" | "requested" | "waitlist" | "declined" };
    track("public_page_saved", { kind: r.kind, to: r.to ?? "event" });
    if (r.kind === "event") {
      setTab("events");
      if (r.status === "in") { setOpenEvent(r.event!); toast("You're on the guest list"); }
      else toast(r.status === "requested" ? "Asked to join. You'll get a notification when the host answers"
        : r.status === "waitlist" ? "It's full, so you're on the waitlist. You'll get a notification if a spot opens up"
        : "The host can't fit you in for this one");
    }
    else if (r.to === "plan") { setTab("plan"); toast(r.added ? `${r.title} is waiting in your meal plan's To schedule tray` : `${r.title} is already in your meal plan`); }
    else { setRecipeView("mine"); setTab("recipes"); toast(r.added ? `Saved ${r.title} to your recipes` : `${r.title} is already one of your recipes`); }
  }, [householdId, clearPublic, toast]);
  useEffect(() => {
    if (session && householdId && pendingPublic) savePublic(pendingPublic);
  }, [session, householdId, pendingPublic, meTick, tab, savePublic]);

  // Signed in with an invite: join the event as a normal guest (answer and dishes carry over).
  const acceptInvite = useCallback(async (token: string, quiet = false) => {
    const { data, error } = await supabase.rpc("accept_event_invite", { p_token: token });
    if (error) {
      const m = errMsg(error);
      if (/profile/i.test(m)) {
        localStorage.setItem(PENDING_INVITE_KEY, token); setPendingInvite(token); setInviteToken(null);
        if (!quiet) { toast("Pick a handle in Community, then the event is added to your Events"); setTab("social"); }
      } else { if (!quiet) toast(m); clearInvite(); }
      return;
    }
    clearInvite(); setOpenEvent(data as string); setTab("events");
  }, [clearInvite, toast]);
  useEffect(() => {
    if (session && householdId && pendingInvite) acceptInvite(pendingInvite, true);
  }, [session, householdId, pendingInvite, tab, meTick, acceptInvite]);

  // Keep the address in step with the section: a new history entry per section change,
  // so Back returns to where you were. Skipped while a sign-in or reset link's tokens are in the address.
  const fromHistory = useRef(false);
  useEffect(() => {
    if (!session || recovering) return;
    const want = `#/${tab}`;
    if (window.location.hash === want) { fromHistory.current = false; return; }
    const url = window.location.pathname + window.location.search + want;
    if (!tabFromHash() && (!window.location.hash || window.location.hash === "#/alerts")) history.replaceState(null, "", url);
    else history.pushState(null, "", url);
    if (!fromHistory.current) window.scrollTo(0, 0);
    fromHistory.current = false;
  }, [tab, session, recovering]);
  useEffect(() => {
    const onPop = () => {
      const t = tabFromHash();
      if (!t) return;
      fromHistory.current = true;
      setTab(t); setOpenHandle(null); setOpenEvent(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  // On a phone the section bar scrolls sideways: keep the open section in view.
  useEffect(() => {
    document.querySelector(".tabs .active")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [tab]);

  // First visit (no cooking profile yet): the 60-second first run, ticked items to three dinners.
  // The longer setup (cooking level, table, allergies) is offered after it, and from your profile.
  useEffect(() => { if (profile === null) setFirstRun(true); }, [profile]);

  const [scanReq, setScanReq] = useState<ScanRequest | null>(null);
  // Shared to the app from another app's Share sheet (Android home-screen app): a link to a recipe
  // or post arrives as ?share_url / ?share_text. Open it in My recipes > Import.
  useEffect(() => {
    if (!householdId) return;
    const q = new URLSearchParams(window.location.search);
    const shared = [q.get("share_url"), q.get("share_text"), q.get("share_title")].join(" ").match(/https?:\/\/\S+/)?.[0];
    if (!q.has("share_url") && !q.has("share_text")) return;
    history.replaceState(null, "", window.location.pathname + "#/recipes");
    if (shared) { setScanReq({ kind: "recipe", link: shared, at: Date.now() }); setRecipeView("mine"); setTab("recipes"); }
  }, [householdId]);
  const goTab = useCallback((t: string) => { setTab(t as Tab); setOpenHandle(null); setOpenEvent(null); }, []);

  if (!ready) return <div className="splash"><Illustration name="market" className="splash-ill" />Tote &amp; Table</div>;
  if (inviteToken && !(joining && !session) && !(session && pendingInvite === inviteToken)) return (
    <GuestEvent token={inviteToken} signedIn={!!session}
      onJoin={(title) => { localStorage.setItem(PENDING_INVITE_KEY, inviteToken); setPendingInvite(inviteToken); setJoining(title); }}
      onAccept={() => acceptInvite(inviteToken)} />
  );
  if (publicToken && !savingPublic && !(session && pendingPublic === publicToken)) return (
    <PublicPage token={publicToken} signedIn={!!session}
      onSave={(v: PublicView, answer?: string) => {
        if (answer) localStorage.setItem(PENDING_ANSWER_KEY, answer); else localStorage.removeItem(PENDING_ANSWER_KEY);
        localStorage.setItem(PENDING_PUBLIC_KEY, publicToken); setPendingPublic(publicToken);
        if (!session) setSavingPublic(v.title);
      }}
      onJoined={(guest) => { history.pushState(null, "", `${window.location.pathname}?invite=${guest}`); setPublicToken(null); setInviteToken(guest); window.scrollTo(0, 0); }}
      onClose={() => { setPublicToken(null); const u = new URL(window.location.href); u.searchParams.delete("p"); history.replaceState(null, "", u.pathname + u.hash); }} />
  );
  if (!session && savingPublic) return <Auth saving={savingPublic} onBack={() => { setSavingPublic(null); localStorage.removeItem(PENDING_PUBLIC_KEY); setPendingPublic(null); }} />;
  if (!session) return <Auth invite={joining} onBack={joining ? () => { setJoining(null); localStorage.removeItem(PENDING_INVITE_KEY); setPendingInvite(null); } : undefined} />;
  if (recovering) return <SetPassword onDone={() => { setRecovering(false); history.replaceState(null, "", window.location.pathname); }} />;
  if (!householdId) return <div className="splash">Setting up your kitchen…</div>;

  const cooking = profile ?? DEFAULT_PROFILE;
  // Anyone can reopen setup from their profile page.
  const showSetup = !!setupOpen || firstRun;
  const hasNeeds = cooking.avoid_allergens.length + cooking.diets.length > 0;
  const ctx: Ctx = {
    householdId, version, refresh: () => setVersion((v) => v + 1), toast, catalog, aliases, guides, go: setTab,
    cooking, saveCooking, startTour: () => setTourStep(0),
    cookFor: cookFor ?? { kind: hasNeeds ? "me" : "anyone" }, setCookFor,
    logMealOut: (d) => { setOutDraft(d); setTab("out"); },
    people, households, reloadHousehold: loadHousehold,
    switchHousehold: async (id) => {
      const { error } = await supabase.rpc("switch_household", { p_household: id });
      if (error) { toast(errMsg(error)); return; }
      await loadHousehold();
      const h = households.find((x) => x.id === id);
      if (h) toast(`Now in ${h.name}`);
    },
    share: (k) => { setOpenHandle(null); setOpenShare({ kind: k, at: Date.now() }); setTab("social"); },
    openDrink: (title) => { setDrinkFocus({ title, at: Date.now() }); setRecipeView("drinks"); setTab("recipes"); window.scrollTo(0, 0); },
  };
  const section = sectionOf(tab);
  const toCommunity = (name: Exclude<CommunityView, "person">) => () => { goTab("social"); setCommunityPick({ name, at: Date.now() }); };
  const toRecipes = (v: RecipeView) => () => { setRecipeView(v); goTab("recipes"); };
  const subNav: { label: string; on: boolean; go: () => void }[] =
    section === "recipes" ? [
      { label: "Library", on: tab === "recipes" && recipeView === "library", go: toRecipes("library") },
      { label: "Quick meals", on: tab === "recipes" && recipeView === "quick", go: toRecipes("quick") },
      { label: "Drinks", on: tab === "recipes" && recipeView === "drinks", go: toRecipes("drinks") },
      { label: "Bottles", on: tab === "recipes" && recipeView === "bottles", go: toRecipes("bottles") },
      { label: "My recipes", on: tab === "recipes" && recipeView === "mine", go: toRecipes("mine") },
      ...(admin ? [{ label: "Review queue", on: tab === "recipes" && recipeView === "review", go: toRecipes("review") }] : []),
      { label: "AI chef", on: tab === "chef", go: () => goTab("chef") },
    ] : section === "plan" ? [
      { label: "This week", on: tab === "plan", go: () => goTab("plan") },
      { label: "Eating out", on: tab === "out", go: () => goTab("out") },
    ] : section === "social" ? [
      { label: "Feed", on: tab === "social" && communityView === "feed", go: toCommunity("feed") },
      { label: "Events", on: tab === "events", go: () => goTab("events") },
      { label: "Groups", on: tab === "social" && communityView === "groups", go: toCommunity("groups") },
      { label: "People", on: tab === "social" && (communityView === "people" || communityView === "person"), go: toCommunity("people") },
      { label: "Profile", on: tab === "social" && communityView === "me", go: toCommunity("me") },
    ] : [];
  const endTour = () => { setTourStep(null); if (!cooking.tour_done_at) saveCooking({ tour_done_at: new Date().toISOString() }); };

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner container">
          <div className="brand"><span className="wordmark">Tote &amp; Table</span><span className="tag">Shop smarter, waste less</span></div>
          <div className="topbar-right">
            <ScanMenu onPick={(r) => {
              track("scan_opened", { kind: r.kind, from: "topbar" });
              setScanReq(r);
              if (r.kind === "recipe") { setRecipeView("mine"); goTab("recipes"); } else goTab(r.kind === "list" ? "list" : "pantry");
            }} />
            <HouseSwitch houses={households} live={live} onSwitch={(id) => ctx.switchHousehold(id)} onManage={() => goTab("home")} />
            <Notifications onOpen={(t) => {
              if (t.page) goTab(t.page);
              else if (t.recipes) { setRecipeView(t.recipes); setTab("recipes"); }
              else if (t.event) { setOpenEvent(t.event); setTab("events"); }
              else if (t.group) { setOpenHandle(null); setOpenGroup({ id: t.group, at: Date.now() }); setTab("social"); }
              else { setOpenHandle(t.handle ?? null); setTab("social"); }
            }} />
            <ProfileMenu me={me} household={households.find((h) => h.is_current) ?? null} onHousehold={() => goTab("home")} onOpen={(s) => { setAccountSection(s); goTab("account"); }} onPublic={(h) => { goTab("social"); setOpenHandle(h); }} />
          </div>
        </div>
        <nav className="tabs container" aria-label="Sections">
          {SECTIONS.map((t) => {
            const on = section === t.id;
            return (
              <button type="button" key={t.id} className={`${on ? "active" : ""}${tourStep !== null && on ? " tour-on" : ""}`} aria-current={on ? "page" : undefined} onClick={() => goTab(t.id)}>
                {t.label}
              </button>
            );
          })}
        </nav>
      </header>
      <nav className="bottom-nav" aria-label="Sections">
        {SECTIONS.map((t) => {
          const on = section === t.id;
          return (
            <button type="button" key={t.id} className={on ? "active" : ""} aria-current={on ? "page" : undefined} aria-label={t.label} onClick={() => goTab(t.id)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[t.id]} /></svg>
              <span>{t.short}</span>
            </button>
          );
        })}
      </nav>
      <main className="container">
        {subNav.length > 0 && (
          <div className="seg section-nav" role="tablist" aria-label={SECTIONS.find((x) => x.id === section)?.label}>
            {subNav.map((x) => (
              <button type="button" key={x.label} role="tab" aria-selected={x.on} className={x.on ? "on" : ""} onClick={x.go}>{x.label}</button>
            ))}
          </div>
        )}
        {!showSetup && tourStep === null && <HomeScreenTip toast={ctx.toast} onSettings={() => { setAccountSection("alerts"); goTab("account"); }} />}
        {tab === "pantry" && <Pantry ctx={ctx} scanReq={scanReq} />}
        {tab === "list" && <MarketList ctx={ctx} scanReq={scanReq} />}
        {tab === "recipes" && <RecipeHub ctx={ctx} view={recipeView} admin={admin} drinkFocus={drinkFocus} scanReq={scanReq} />}
        {tab === "plan" && <MealPlan ctx={ctx} />}
        {tab === "out" && <EatingOut ctx={ctx} draft={outDraft} onDraftUsed={clearOutDraft} />}
        {tab === "chef" && <AIChef ctx={ctx} />}
        {tab === "social" && <Community ctx={ctx} openHandle={openHandle} openShare={openShare} openGroup={openGroup} pick={communityPick} onView={setCommunityView} />}
        {tab === "events" && <Events ctx={ctx} openEvent={openEvent} />}
        {tab === "home" && <Household ctx={ctx} onAccount={() => { setAccountSection("cooking"); goTab("account"); }} />}
        {tab === "account" && (
          <Account ctx={ctx} admin={admin} section={accountSection} setSection={setAccountSection} onSaved={() => setMeTick((n) => n + 1)}
            onSetup={() => setSetupOpen("full")} onPublic={(h) => { goTab("social"); setOpenHandle(h); }} />
        )}
      </main>
      {firstRun && householdId && (
        <FirstRun ctx={ctx} save={saveCooking} onDone={(to) => {
          setFirstRun(false);
          if (to === "setup") setSetupOpen("quick");
          else { setRecipeView("library"); goTab("recipes"); }
        }} />
      )}
      {setupOpen && !firstRun && profile !== undefined && (
        <Onboarding ctx={ctx} profile={cooking} save={saveCooking} quick={setupOpen === "quick"} onDone={(tour) => {
          setSetupOpen(false);
          if (tour) setTourStep(0);
        }} />
      )}
      {tourStep !== null && !showSetup && <Tour step={tourStep} setStep={setTourStep} go={goTab} done={endTour} />}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </div>
  );
}
