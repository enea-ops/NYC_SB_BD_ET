import { useEffect } from "react";

// A short guided tour of each tab, shown once after setup (and on request from your profile).
export const TOUR: { tab: string; title: string; body: string }[] = [
  { tab: "pantry", title: "Pantry", body: "What you have at home. Add things as you buy them and remove them as you use them up. Every recipe is ranked by what's here." },
  { tab: "list", title: "Market list", body: "Your shopping list, shared live with your household. Check things off as you shop and they move into the pantry. In the store, it sorts by aisle." },
  { tab: "recipes", title: "Recipes", body: "Hundreds of recipes, ready-to-cook first, that fit everyone's allergies and diets. Quick meals, your own recipes and the AI chef are in the row at the top." },
  { tab: "plan", title: "Meal plan", body: "Plan the week by day and meal, then shop for the whole week in one tap. Eating out, next to This week, keeps your favorite spots and a log of meals out." },
  { tab: "social", title: "Community", body: "Share recipes and follow other cooks, join groups, and host potlucks under Events where guests claim dishes. Your profile stays private until you choose otherwise." },
  { tab: "home", title: "Household and you", body: "Invite the people you live with and add family members without an account. Household, your cooking level, allergies and password are all under the round button next to the bell, where you can also take this tour again." },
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
