import { defineTheme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral";

// One recipe for every Tote & Table direction. A direction is a palette, three
// faces, a corner and a shadow; this maps it onto Astryx's semantic tokens AND
// onto the app's own token names (--color-paper, --font-display, ...), so the
// screens still drawn with the older CSS take on the same direction.
export interface Direction {
  name: string;
  label: string;
  paper: string; paper2: string; paper3: string; sheet: string;
  ink: string; ink2: string; muted: string; rule: string; ruleStrong: string;
  accent: string; accentDeep: string; accentSoft: string; accentInk: string;
  week: [string, string, string, string, string, string, string];
  display: string; heading: string; body: string; mono: string;
  displayWeight: string; headingWeight: "normal" | "medium" | "semibold" | "bold";
  trackingDisplay: string; displayCase: "none" | "uppercase";
  radiusElement: string; radiusContainer: string; radiusPill: string;
  shadowCard: string; shadowLift: string;
  buttonCase: "none" | "uppercase";
  figureSize: string;
}

export function makeTheme(d: Direction) {
  const btnEdge = `0 0 0 1px ${d.ink}`;
  return defineTheme({
    name: d.name,
    extends: neutralTheme,
    typography: {
      scale: { base: 16, ratio: 1.2 },
      body: { family: d.body.split(",")[0].replace(/"/g, ""), fallbacks: d.body.split(",").slice(1).join(",").trim() },
      heading: { family: d.heading.split(",")[0].replace(/"/g, ""), fallbacks: d.heading.split(",").slice(1).join(",").trim(), weight: d.headingWeight },
      code: { family: d.mono.split(",")[0].replace(/"/g, ""), fallbacks: d.mono.split(",").slice(1).join(",").trim() },
    },
    tokens: {
      "--text-body-leading": "1.55",
      "--color-accent": d.accent,
      "--color-accent-muted": d.accentSoft,
      "--color-on-accent": d.accentInk,
      "--color-text-accent": d.accentDeep,
      "--color-icon-accent": d.accentDeep,
      "--color-background-body": d.paper,
      "--color-background-surface": d.sheet,
      "--color-background-card": d.sheet,
      "--color-background-popover": d.sheet,
      "--color-background-muted": d.paper2,
      "--color-text-primary": d.ink,
      "--color-text-secondary": d.muted,
      "--color-icon-primary": d.ink2,
      "--color-icon-secondary": d.muted,
      "--color-border": d.rule,
      "--color-border-emphasized": d.ruleStrong,
      "--color-border-control": d.muted,
      "--color-overlay-hover": `color-mix(in oklab, ${d.ink} 6%, transparent)`,
      "--color-overlay-pressed": `color-mix(in oklab, ${d.ink} 12%, transparent)`,
      "--color-error": "oklch(52% 0.19 27)",
      "--color-success": "oklch(50% 0.12 150)",
      "--focus-outline-color": d.accentDeep,
      "--radius-element": d.radiusElement,
      "--radius-container": d.radiusContainer,
      "--radius-inner": d.radiusElement,
      "--shadow-low": "none",
      "--shadow-med": d.shadowCard,
      "--shadow-high": d.shadowLift,
    },
    localTokens: {
      // The app's own names, so older screens follow the direction.
      "--color-paper": d.paper, "--color-paper-2": d.paper2, "--color-paper-3": d.paper3,
      "--color-ink": d.ink, "--color-ink-2": d.ink2, "--color-muted": d.muted, "--color-rule": d.rule,
      "--color-accent-deep": d.accentDeep, "--color-accent-soft": d.accentSoft, "--color-accent-ink": d.accentInk,
      "--color-focus": d.accentDeep,
      "--light": d.sheet, "--glint": d.sheet,
      "--p-mon": d.week[0], "--p-tue": d.week[1], "--p-wed": d.week[2], "--p-thu": d.week[3],
      "--p-fri": d.week[4], "--p-sat": d.week[5], "--p-sun": d.week[6],
      "--font-display": d.display, "--font-heading": d.heading, "--font-body": d.body, "--font-outlier": d.mono,
      "--display-weight": d.displayWeight, "--tracking-display": d.trackingDisplay, "--display-case": d.displayCase,
      "--radius-card": d.radiusContainer, "--radius-input": d.radiusElement, "--radius-pill": d.radiusPill,
      "--shadow-card": d.shadowCard, "--shadow-lift": d.shadowLift,
      "--grain": "none",
      "--figure-size": d.figureSize,
    },
    components: {
      button: {
        base: { fontWeight: "500", borderRadius: d.radiusPill, textTransform: d.buttonCase, fontFamily: d.body },
        "variant:secondary": {
          backgroundColor: "transparent", color: d.ink, boxShadow: btnEdge,
          ":hover": { backgroundColor: d.paper2 },
        },
        "variant:primary": {
          backgroundColor: d.accent, color: d.accentInk,
          ":hover": { backgroundColor: d.accentDeep },
        },
        "variant:ghost": { color: d.ink2, ":hover": { backgroundColor: d.paper2, color: d.ink } },
        "size:sm": { fontSize: "0.8125rem" },
      },
    },
  });
}
