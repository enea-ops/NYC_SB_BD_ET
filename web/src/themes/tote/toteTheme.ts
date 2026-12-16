import { defineTheme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral";

// Tote & Table's Astryx theme: the Hallmark "Dose" look (warm paper, one green,
// Schibsted Grotesk headings, Instrument Sans body, DM Mono for numbers and
// labels) mapped onto Astryx's semantic tokens. Values mirror src/tokens.css;
// change both together. Light only, like the rest of the app.
const paper = "oklch(97.6% 0.011 88)";
const paper3 = "oklch(93% 0.036 160)";
const ink = "oklch(21% 0.025 170)";
const ink2 = "oklch(31% 0.02 170)";
const muted = "oklch(49% 0.024 165)";
const rule = "oklch(86.5% 0.022 140)";
const accent = "oklch(50% 0.13 160)";
const accentDeep = "oklch(42% 0.11 162)";
const accentSoft = "oklch(88% 0.08 160)";
const surface = `color-mix(in oklab, oklch(100% 0 0) 72%, ${paper})`;

export const toteTheme = defineTheme({
  name: "tote",
  extends: neutralTheme,
  typography: {
    scale: { base: 16, ratio: 1.2 },
    body: { family: "Instrument Sans", fallbacks: "ui-sans-serif, sans-serif" },
    heading: {
      family: "Schibsted Grotesk",
      fallbacks: "ui-sans-serif, sans-serif",
      weight: "bold",
    },
    code: { family: "DM Mono", fallbacks: "ui-monospace, monospace" },
  },
  tokens: {
    // Body text matches base.css (1.55 leading) so nothing shifts under <Theme>.
    "--text-body-leading": "1.55",
    "--color-accent": accent,
    "--color-accent-muted": accentSoft,
    "--color-on-accent": "oklch(99% 0.006 160)",
    "--color-text-accent": accentDeep,
    "--color-icon-accent": accentDeep,
    "--color-background-body": paper,
    "--color-background-surface": surface,
    "--color-background-card": surface,
    "--color-background-popover": surface,
    "--color-background-muted": paper3,
    "--color-text-primary": ink,
    "--color-text-secondary": muted,
    "--color-icon-primary": ink2,
    "--color-icon-secondary": muted,
    "--color-border": rule,
    "--color-border-emphasized": rule,
    "--color-border-control": muted,
    // These two names are also Dose tokens; keep Dose's values.
    "--color-error": "oklch(52% 0.19 27)",
    "--color-success": "oklch(50% 0.12 150)",
    "--focus-outline-color": "oklch(45% 0.14 160)",
    "--radius-element": "10px",
    "--radius-container": "14px",
    "--shadow-low": "0 1px 2px oklch(30% 0.03 165 / 0.08)",
    "--shadow-med": "0 1px 2px oklch(30% 0.03 165 / 0.08), 0 24px 48px -24px oklch(40% 0.08 165 / 0.35)",
  },
  // Buttons keep the Dose feel: a paper button with a 2px ledge that presses
  // down, a green gradient primary, and quiet ghost buttons.
  components: {
    button: {
      base: { fontWeight: "500", borderRadius: "10px" },
      "variant:secondary": {
        backgroundColor: surface,
        color: ink,
        boxShadow: `inset 0 1px 0 oklch(100% 0 0), 0 0 0 1px ${rule}, 0 2px 0 ${rule}`,
        ":hover": { backgroundColor: "oklch(100% 0 0)", boxShadow: `inset 0 1px 0 oklch(100% 0 0), 0 0 0 1px ${muted}, 0 2px 0 ${muted}` },
        ":active": { transform: "translateY(2px)", boxShadow: `inset 0 1px 0 oklch(100% 0 0), 0 0 0 1px ${muted}` },
      },
      "variant:primary": {
        backgroundImage: `linear-gradient(${accent}, ${accentDeep})`,
        boxShadow: `0 0 0 1px ${accentDeep}, 0 2px 0 ${accentDeep}`,
        ":hover": { backgroundImage: "none", backgroundColor: accentDeep },
        ":active": { transform: "translateY(2px)", boxShadow: `0 0 0 1px ${accentDeep}` },
      },
      "variant:ghost": {
        color: ink2,
        ":hover": { backgroundColor: paper3, color: ink },
      },
      "size:sm": { fontSize: "0.8125rem" },
    },
  },
});
