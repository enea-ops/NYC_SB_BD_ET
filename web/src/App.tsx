import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, errMsg, ING_COLS, GUIDE_COLS, type Ingredient, type StorageGuide } from "./supabase";
import Auth, { SetPassword } from "./components/Auth";
import type { ShareKind } from "./components/ShareComposer";
import Pantry from "./components/Pantry";
import MarketList from "./components/MarketList";
import RecipeHub, { type RecipeView } from "./components/RecipeHub";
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
import Tour from "./components/Tour";
import ProfileMenu, { type AccountSection, type Me } from "./components/ProfileMenu";
import Account from "./components/Account";
import GuestEvent from "./components/GuestEvent";
import { PENDING_INVITE_KEY } from "./social";
import HouseSwitch from "./components/HouseSwitch";
import type { HouseholdSummary, Person } from "./household";
import { useCookingProfile, DEFAULT_PROFILE, type CookingProfile } from "./profile";

const TABS = [
  { id: "pantry", label: "Pantry" },
  { id: "list", label: "Market list" },
  { id: "recipes", label: "Recipes" },
  { id: "plan", label: "Meal plan" },
  { id: "out", label: "Eating out" },
  { id: "chef", label: "AI chef" },
  { id: "social", label: "Community" },
  { id: "events", label: "Events" },
  { id: "home", label: "Household" },
] as const;
// "account" is the profile page behind the avatar next to the bell; it has no tab of its own.
type Tab = (typeof TABS)[number]["id"] | "account";
const TAB_IDS = new Set<string>([...TABS.map((t) => t.id), "account"]);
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
}

export type CookFor = { kind: "anyone" | "me" | "household" } | { kind: "event"; event: string; title: string };

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [householdId, setHouseholdId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(() => tabFromHash() ?? "pantry");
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
  const [recipeView, setRecipeView] = useState<RecipeView | null>(null);
  // True after someone opens a password reset link: they choose a new password before anything else.
  const { profile, save: saveCooking } = useCookingProfile(session?.user.id);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [cookFor, setCookFor] = useState<CookFor | null>(null);
  const [outDraft, setOutDraft] = useState<OutDraft | null>(null);
  const clearOutDraft = useCallback(() => setOutDraft(null), []);
  const [accountSection, setAccountSection] = useState<AccountSection>("profile");
  const [me, setMe] = useState<Me>({ email: null, handle: null, name: null });
  const [meTick, setMeTick] = useState(0);
  const [recovering, setRecovering] = useState(() => /type=recovery/.test(window.location.hash));
  // An emailed event invite (?invite=<token>): a guest page that works without an account.
  const [inviteToken, setInviteToken] = useState(() => new URLSearchParams(window.location.search).get("invite"));
  const [joining, setJoining] = useState<string | null>(null);   // event title while signing up from an invite
  const [pendingInvite, setPendingInvite] = useState(() => localStorage.getItem(PENDING_INVITE_KEY));

  useEffect(() => {
    // Guest (anonymous) access was removed: sign out any guest session left in the browser.
    const accept = (s: Session | null) => {
      if (s?.user.is_anonymous) { supabase.auth.signOut(); return null; }
      return s;
    };
    supabase.auth.getSession().then(({ data }) => { setSession(accept(data.session)); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      if (e === "PASSWORD_RECOVERY") setRecovering(true);
      setSession(accept(s));
    });
    return () => data.subscription.unsubscribe();
  }, []);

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
    for (const table of ["shopping_items", "pantry_items", "meal_plan", "spots", "meals_out"]) {
      ch.on("postgres_changes", { event: "*", schema: "public", table, filter }, bump);
    }
    ch.subscribe((status) => setLive(status === "SUBSCRIBED"));
    return () => { supabase.removeChannel(ch); };
  }, [householdId]);

  // Who is signed in, for the avatar next to the bell.
  useEffect(() => {
    if (!session) return;
    supabase.from("profiles").select("handle,display_name").eq("user_id", session.user.id).maybeSingle()
      .then(({ data }) => setMe({ email: session.user.email ?? null, handle: data?.handle ?? null, name: data?.display_name ?? null }));
  }, [session, meTick]);

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    window.clearTimeout((toast as unknown as { t?: number }).t);
    (toast as unknown as { t?: number }).t = window.setTimeout(() => setToastMsg(null), /error|not |could|declined|please|failed/i.test(m) ? 8000 : 3200);
  }, []);

  const clearInvite = useCallback(() => {
    localStorage.removeItem(PENDING_INVITE_KEY); setPendingInvite(null); setInviteToken(null); setJoining(null);
    const u = new URL(window.location.href); u.searchParams.delete("invite"); history.replaceState(null, "", u.pathname + u.search + u.hash);
  }, []);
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
    if (!tabFromHash() && !window.location.hash) history.replaceState(null, "", url);
    else history.pushState(null, "", url);
    if (!fromHistory.current) window.scrollTo(0, 0);
    fromHistory.current = false;
  }, [tab, session, recovering]);
  useEffect(() => {
    const onPop = () => {
      const t = tabFromHash();
      if (!t) return;
      fromHistory.current = true;
      setTab(t); setOpenHandle(null); setOpenEvent(null); setRecipeView(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  // On a phone the section bar scrolls sideways: keep the open section in view.
  useEffect(() => {
    document.querySelector(".tabs .active")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [tab]);

  // First visit (no cooking profile yet): open setup. It stays open while the answers are saved.
  useEffect(() => { if (profile === null) setSetupOpen(true); }, [profile]);

  const goTab = useCallback((t: string) => { setTab(t as Tab); setOpenHandle(null); setOpenEvent(null); setRecipeView(null); }, []);

  if (!ready) return <div className="splash"><Illustration name="market" className="splash-ill" />Tote &amp; Table</div>;
  if (inviteToken && !(joining && !session) && !(session && pendingInvite === inviteToken)) return (
    <GuestEvent token={inviteToken} signedIn={!!session}
      onJoin={(title) => { localStorage.setItem(PENDING_INVITE_KEY, inviteToken); setPendingInvite(inviteToken); setJoining(title); }}
      onAccept={() => acceptInvite(inviteToken)} />
  );
  if (!session) return <Auth invite={joining} onBack={joining ? () => { setJoining(null); localStorage.removeItem(PENDING_INVITE_KEY); setPendingInvite(null); } : undefined} />;
  if (recovering) return <SetPassword onDone={() => { setRecovering(false); history.replaceState(null, "", window.location.pathname); }} />;
  if (!householdId) return <div className="splash">Setting up your kitchen…</div>;

  const cooking = profile ?? DEFAULT_PROFILE;
  // Anyone can reopen setup from their profile page.
  const showSetup = setupOpen;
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
  };
  const endTour = () => { setTourStep(null); if (!cooking.tour_done_at) saveCooking({ tour_done_at: new Date().toISOString() }); };

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner container">
          <div className="brand"><span className="wordmark">Tote &amp; Table</span><span className="tag">Shop smarter, waste less</span></div>
          <div className="topbar-right">
            <HouseSwitch houses={households} live={live} onSwitch={(id) => ctx.switchHousehold(id)} onManage={() => goTab("home")} />
            <Notifications onOpen={(t) => {
              if (t.recipes) { setRecipeView(t.recipes); setTab("recipes"); }
              else if (t.event) { setOpenEvent(t.event); setTab("events"); }
              else if (t.group) { setOpenHandle(null); setOpenGroup({ id: t.group, at: Date.now() }); setTab("social"); }
              else { setOpenHandle(t.handle ?? null); setTab("social"); }
            }} />
            <ProfileMenu me={me} onOpen={(s) => { setAccountSection(s); goTab("account"); }} onPublic={(h) => { goTab("social"); setOpenHandle(h); }} />
          </div>
        </div>
        <nav className="tabs container" aria-label="Sections">
          {TABS.map((t) => (
            <button type="button" key={t.id} className={`${tab === t.id ? "active" : ""}${tourStep !== null && tab === t.id ? " tour-on" : ""}`} aria-current={tab === t.id ? "page" : undefined} onClick={() => { setTab(t.id); setOpenHandle(null); setOpenEvent(null); setRecipeView(null); }}>
              {t.label}
            </button>
          ))}
        </nav>
      </header>
      <main className="container">
        {tab === "pantry" && <Pantry ctx={ctx} />}
        {tab === "list" && <MarketList ctx={ctx} />}
        {tab === "recipes" && <RecipeHub ctx={ctx} initial={recipeView} />}
        {tab === "plan" && <MealPlan ctx={ctx} />}
        {tab === "out" && <EatingOut ctx={ctx} draft={outDraft} onDraftUsed={clearOutDraft} />}
        {tab === "chef" && <AIChef ctx={ctx} />}
        {tab === "social" && <Community ctx={ctx} openHandle={openHandle} openShare={openShare} openGroup={openGroup} />}
        {tab === "events" && <Events ctx={ctx} openEvent={openEvent} />}
        {tab === "home" && <Household ctx={ctx} onAccount={() => { setAccountSection("cooking"); goTab("account"); }} />}
        {tab === "account" && (
          <Account ctx={ctx} section={accountSection} setSection={setAccountSection} onSaved={() => setMeTick((n) => n + 1)}
            onSetup={() => setSetupOpen(true)} onPublic={(h) => { goTab("social"); setOpenHandle(h); }} />
        )}
      </main>
      {showSetup && profile !== undefined && (
        <Onboarding ctx={ctx} profile={cooking} save={saveCooking} onDone={(tour) => {
          setSetupOpen(false);
          if (tour) setTourStep(0);
        }} />
      )}
      {tourStep !== null && !showSetup && <Tour step={tourStep} setStep={setTourStep} go={goTab} done={endTour} />}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </div>
  );
}
