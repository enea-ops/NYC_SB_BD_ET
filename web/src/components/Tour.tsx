import { useEffect } from "react";

// A short guided tour of each tab, shown once after setup (and on request from your profile).
export const TOUR: { tab: string; title: string; body: string }[] = [
  { tab: "pantry", title: "Pantry", body: "What you have at home. Add things as you buy them and remove them as you use them up. Every recipe is ranked by what's here." },
  { tab: "list", title: "Market list", body: "Your shopping list, shared live with your household. Check things off as you shop and they move into the pantry. In the store, it sorts by aisle." },
  { tab: "recipes", title: "Recipes", body: "Over 300 recipes, ready-to-cook first. Choose who you're cooking for and only dishes that fit everyone's allergies and diets show. Open one for prep and cook time, nutrition, tips for your level, and amounts scaled to your table." },
  { tab: "plan", title: "Meal plan", body: "Plan the week by day and meal, then shop for the whole week in one tap. Not cooking tonight? Mark a slot as eating out, takeout or leftovers." },
  { tab: "out", title: "Eating out", body: "Your own guide to good local places and the dishes worth ordering, plus a log of meals out. Scan a receipt to log one, and switch on spending tracking if you want totals." },
  { tab: "chef", title: "AI chef", body: "Stuck? Ask for a new idea built from what's in your pantry and on your list." },
  { tab: "social", title: "Community", body: "Share recipes and market lists and follow other cooks. Your profile stays private until you choose otherwise." },
  { tab: "events", title: "Events", body: "Host a potluck or dinner, invite friends, and let guests claim dishes. Menus can respect everyone's needs without showing whose they are." },
  { tab: "home", title: "Household", body: "Invite the people you live with and add family members without an account. Your own cooking level, allergies, profile and password are under the round button next to the bell, where you can also take this tour again." },
];

export default function Tour({ step, setStep, go, done }: {
  step: number; setStep: (n: number) => void; go: (tab: string) => void; done: () => void;
}) {
  const s = TOUR[step];
  useEffect(() => {
    if (!s) return;
    go(s.tab);
    // On a phone the tab bar scrolls sideways: bring the tab being described into view
    const t = window.setTimeout(() => document.querySelector(".tabs .active")?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }), 50);
    return () => window.clearTimeout(t);
  }, [s, go]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") done(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [done]);
  if (!s) return null;
  const last = step === TOUR.length - 1;
  return (
    <aside className="tour" role="dialog" aria-live="polite" aria-label="App tour">
      <div className="tour-count mono">{step + 1} of {TOUR.length}</div>
      <h2>{s.title}</h2>
      <p>{s.body}</p>
      <div className="row gap">
        <button type="button" className="ghost sm" onClick={done}>{last ? "Close" : "Skip tour"}</button>
        <span className="grow" />
        {step > 0 && <button type="button" className="sm" onClick={() => setStep(step - 1)}>Back</button>}
        <button type="button" className="sm primary" onClick={() => (last ? done() : setStep(step + 1))}>{last ? "Start cooking" : "Next"}</button>
      </div>
    </aside>
  );
}
