import { makeTheme, type Direction } from "./makeTheme";

// Three directions dealt by Hallmark for the fresh design (seed
// household-pantry-market-list-1f14·0b710bf6·2026-12-16·r0). Each is a
// material only: palette, faces, corners. The layout is shared.

// Broadside: a market-day poster. Buff stock, near-black ink, wood-type caps,
// square corners, one vermilion.
export const broadside: Direction = {
  name: "broadside", label: "Broadside",
  paper: "oklch(92% 0.028 88)", paper2: "oklch(88.5% 0.032 88)", paper3: "oklch(85% 0.036 86)", sheet: "oklch(95% 0.02 88)",
  ink: "oklch(18% 0.01 50)", ink2: "oklch(30% 0.012 50)", muted: "oklch(43% 0.02 62)", rule: "oklch(75% 0.028 82)", ruleStrong: "oklch(18% 0.01 50)",
  accent: "oklch(53% 0.19 33)", accentDeep: "oklch(46% 0.17 33)", accentSoft: "oklch(85% 0.06 40)", accentInk: "oklch(95.5% 0.018 88)",
  week: ["oklch(86% 0.05 40)", "oklch(88% 0.05 70)", "oklch(90% 0.05 95)", "oklch(86% 0.04 140)", "oklch(86% 0.03 220)", "oklch(84% 0.03 280)", "oklch(85% 0.04 340)"],
  display: '"Six Caps", Impact, sans-serif', heading: '"Bevan", Georgia, serif', body: '"Archivo Narrow", "Arial Narrow", ui-sans-serif, sans-serif', mono: '"Archivo Narrow", "Arial Narrow", ui-sans-serif, sans-serif',
  displayWeight: "400", headingWeight: "normal", trackingDisplay: "0.02em", displayCase: "uppercase",
  radiusElement: "0px", radiusContainer: "0px", radiusPill: "0px",
  shadowCard: "none", shadowLift: "none", buttonCase: "uppercase", figureSize: "4.5rem",
};

// Almanac: a printed reference table. Cool slate stock with a pale sheet,
// blue-black ink, grotesk heads over a reading serif, mono figures, one magenta.
export const almanac: Direction = {
  name: "almanac", label: "Almanac",
  paper: "oklch(84% 0.012 245)", paper2: "oklch(81% 0.012 245)", paper3: "oklch(77% 0.012 245)", sheet: "oklch(93.5% 0.008 245)",
  ink: "oklch(16% 0.02 245)", ink2: "oklch(24% 0.018 245)", muted: "oklch(38% 0.016 245)", rule: "oklch(73% 0.013 240)", ruleStrong: "oklch(32% 0.018 240)",
  accent: "oklch(45% 0.18 350)", accentDeep: "oklch(37% 0.16 350)", accentSoft: "oklch(86% 0.05 350)", accentInk: "oklch(97% 0.006 245)",
  week: ["oklch(88% 0.03 20)", "oklch(89% 0.03 70)", "oklch(91% 0.03 100)", "oklch(88% 0.03 160)", "oklch(88% 0.03 220)", "oklch(87% 0.03 280)", "oklch(87% 0.04 340)"],
  display: '"Hanken Grotesk", ui-sans-serif, system-ui, sans-serif', heading: '"Hanken Grotesk", ui-sans-serif, system-ui, sans-serif', body: '"Newsreader", ui-serif, Georgia, serif', mono: '"IBM Plex Mono", ui-monospace, monospace',
  displayWeight: "600", headingWeight: "semibold", trackingDisplay: "-0.02em", displayCase: "none",
  radiusElement: "2px", radiusContainer: "0px", radiusPill: "2px",
  shadowCard: "none", shadowLift: "none", buttonCase: "none", figureSize: "2.75rem",
};

// Solstice: a farm-stand label in late light. Cream paper, warm brown ink,
// a fat serif display, gold hairlines, hard paper shadows, vermilion signal.
export const solstice: Direction = {
  name: "solstice", label: "Solstice",
  paper: "oklch(94% 0.03 80)", paper2: "oklch(91.5% 0.04 80)", paper3: "oklch(89% 0.05 80)", sheet: "oklch(97% 0.02 85)",
  ink: "oklch(27% 0.05 50)", ink2: "oklch(36% 0.05 50)", muted: "oklch(48% 0.06 55)", rule: "oklch(84% 0.06 78)", ruleStrong: "oklch(74% 0.14 75)",
  accent: "oklch(54% 0.2 24)", accentDeep: "oklch(47% 0.18 24)", accentSoft: "oklch(88% 0.07 60)", accentInk: "oklch(97% 0.02 85)",
  week: ["oklch(88% 0.06 30)", "oklch(89% 0.07 60)", "oklch(91% 0.08 90)", "oklch(88% 0.05 130)", "oklch(88% 0.04 200)", "oklch(87% 0.04 300)", "oklch(87% 0.05 350)"],
  display: '"Yeseva One", ui-serif, Georgia, serif', heading: '"Yeseva One", ui-serif, Georgia, serif', body: '"Archivo", ui-sans-serif, sans-serif', mono: '"Archivo Narrow", ui-sans-serif, sans-serif',
  displayWeight: "400", headingWeight: "normal", trackingDisplay: "-0.005em", displayCase: "none",
  radiusElement: "999px", radiusContainer: "0px", radiusPill: "999px",
  shadowCard: "10px 10px 0 oklch(89% 0.05 80)", shadowLift: "14px 14px 0 oklch(86% 0.06 78)", buttonCase: "none", figureSize: "3rem",
};

export const DIRECTIONS = { broadside, almanac, solstice } as const;
export type DirectionName = keyof typeof DIRECTIONS;
export const THEMES = {
  broadside: makeTheme(broadside),
  almanac: makeTheme(almanac),
  solstice: makeTheme(solstice),
};

// Prototype switch while a direction is chosen: ?look=broadside|almanac|solstice.
export function currentLook(): DirectionName {
  const q = new URLSearchParams(window.location.search).get("look");
  if (q && q in DIRECTIONS) { localStorage.setItem("tote-look", q); return q as DirectionName; }
  const s = localStorage.getItem("tote-look");
  return s && s in DIRECTIONS ? (s as DirectionName) : "almanac";
}
