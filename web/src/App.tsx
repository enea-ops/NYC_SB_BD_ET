import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, ING_COLS, GUIDE_COLS, type Ingredient, type StorageGuide } from "./supabase";
import Auth, { SetPassword } from "./components/Auth";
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
import { useCookingProfile, DEFAULT_PROFILE, type CookingProfile } from "./profile";
import * as stylex from "@stylexjs/stylex";
import { AppShell } from "@astryxdesign/core/AppShell";
import { SideNav, SideNavItem, SideNavSection } from "@astryxdesign/core/SideNav";
import { TopNav } from "@astryxdesign/core/TopNav";
import { HStack } from "@astryxdesign/core/Stack";
import { StatusDot } from "@astryxdesign/core/StatusDot";
import { BookOpen, CalendarDays, ChefHat, House, PartyPopper, Refrigerator, ShoppingBasket, Users, Utensils } from "lucide-react";

// Nine places, in three groups: the kitchen, food away from home, and people.
const TABS = [
  { id: "pantry", label: "Pantry", icon: Refrigerator, group: "Kitchen" },
  { id: "list", label: "Market list", icon: ShoppingBasket, group: "Kitchen" },
  { id: "recipes", label: "Recipes", icon: BookOpen, group: "Kitchen" },
  { id: "plan", label: "Meal plan", icon: CalendarDays, group: "Kitchen" },
  { id: "out", label: "Eating out", icon: Utensils, group: "Out and about" },
  { id: "chef", label: "AI chef", icon: ChefHat, group: "Out and about" },
  { id: "social", label: "Community", icon: Users, group: "People" },
  { id: "events", label: "Events", icon: PartyPopper, group: "People" },
  { id: "home", label: "Household", icon: House, group: "People" },
] as const;
const GROUPS = ["Kitchen", "Out and about", "People"] as const;
// "account" is the profile page behind the avatar next to the bell; it has no tab of its own.
type Tab = (typeof TABS)[number]["id"] | "account";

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
}

export type CookFor = { kind: "anyone" | "me" | "household" } | { kind: "event"; event: string; title: string };

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [householdId, setHouseholdId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("pantry");
  const [version, setVersion] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<Ingredient[]>([]);
  const [aliases, setAliases] = useState<Record<string, number>>({});
  const [guides, setGuides] = useState<Record<string, StorageGuide>>({});
  const [live, setLive] = useState(false);
  // Deep links from notifications: a person's profile or an event.
  const [openHandle, setOpenHandle] = useState<string | null>(null);
  const [openEvent, setOpenEvent] = useState<string | null>(null);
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

  const loadHousehold = useCallback(async () => {
    const { data } = await supabase.rpc("my_household");
    setHouseholdId(data as string | null);
  }, []);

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

  // First visit (no cooking profile yet): open setup. It stays open while the answers are saved.
  useEffect(() => { if (profile === null) setSetupOpen(true); }, [profile]);

  const goTab = useCallback((t: string) => { setTab(t as Tab); setOpenHandle(null); setOpenEvent(null); setRecipeView(null); }, []);

  if (!ready) return <div className="splash"><Illustration name="market" className="splash-ill" />Tote &amp; Table</div>;
  if (!session) return <Auth />;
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
  };
  const endTour = () => { setTourStep(null); if (!cooking.tour_done_at) saveCooking({ tour_done_at: new Date().toISOString() }); };

  const open = (t: Tab) => { setTab(t); setOpenHandle(null); setOpenEvent(null); setRecipeView(null); };
  const nav = (
    <SideNav
      footer={
        <SideNavSection title="Household status" isHeaderHidden>
          <HStack gap={2} vAlign="center" paddingInline={3} paddingBlock={2}>
            <StatusDot variant={live ? "success" : "neutral"} label={live ? "Live with your household" : "Connecting"} />
            <span className="nav-status">{live ? "Live with your household" : "Connecting"}</span>
          </HStack>
        </SideNavSection>
      }>
      {GROUPS.map((g) => (
        <SideNavSection key={g} title={g}>
          {TABS.filter((t) => t.group === g).map((t) => (
            <SideNavItem key={t.id} label={t.label} icon={t.icon} isSelected={tab === t.id} onClick={() => open(t.id)} />
          ))}
        </SideNavSection>
      ))}
    </SideNav>
  );
  const bar = (
    <TopNav label="Tote & Table" heading={
      <HStack gap={2} vAlign="center">
        <Illustration name="market" className="nav-mark" />
        <span className="wordmark-fresh">Tote &amp; Table</span>
      </HStack>
    } endContent={
      <HStack gap={2} vAlign="center">
        <Notifications onOpen={(t) => {
          if (t.recipes) { setRecipeView(t.recipes); setTab("recipes"); }
          else if (t.event) { setOpenEvent(t.event); setTab("events"); }
          else { setOpenHandle(t.handle ?? null); setTab("social"); }
        }} />
        <ProfileMenu me={me} onOpen={(s) => { setAccountSection(s); goTab("account"); }} onPublic={(h) => { goTab("social"); setOpenHandle(h); }} />
      </HStack>
    } />
  );

  return (
    <AppShell height="auto" variant="wash" sideNav={nav} topNav={bar} xstyle={shell.root}>
      <div className={`app${tourStep !== null ? " touring" : ""}`}>
      <div className="container page">
        {tab === "pantry" && <Pantry ctx={ctx} />}
        {tab === "list" && <MarketList ctx={ctx} />}
        {tab === "recipes" && <RecipeHub ctx={ctx} initial={recipeView} />}
        {tab === "plan" && <MealPlan ctx={ctx} />}
        {tab === "out" && <EatingOut ctx={ctx} draft={outDraft} onDraftUsed={clearOutDraft} />}
        {tab === "chef" && <AIChef ctx={ctx} />}
        {tab === "social" && <Community ctx={ctx} openHandle={openHandle} />}
        {tab === "events" && <Events ctx={ctx} openEvent={openEvent} />}
        {tab === "home" && <Household ctx={ctx} onJoined={loadHousehold} onAccount={() => { setAccountSection("cooking"); goTab("account"); }} />}
        {tab === "account" && (
          <Account ctx={ctx} section={accountSection} setSection={setAccountSection} onSaved={() => setMeTick((n) => n + 1)}
            onSetup={() => setSetupOpen(true)} onPublic={(h) => { goTab("social"); setOpenHandle(h); }} />
        )}
      </div>
      {showSetup && profile !== undefined && (
        <Onboarding ctx={ctx} profile={cooking} save={saveCooking} onDone={(tour) => {
          setSetupOpen(false);
          if (tour) setTourStep(0);
        }} />
      )}
      {tourStep !== null && !showSetup && <Tour step={tourStep} setStep={setTourStep} go={goTab} done={endTour} />}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
      </div>
    </AppShell>
  );
}

const shell = stylex.create({
  root: { backgroundColor: "var(--color-background-body)" },
});
