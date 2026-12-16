# AGENTS.md

Project-specific guidance for AI coding agents.

## Tote & Table: how Astryx fits here (read before the Astryx block)

- The app's look is the Hallmark "Dose" design: warm paper surfaces, one green
  accent, original line illustrations, no emoji. Its tokens live in
  `src/tokens.css` and its screens use plain CSS files (`styles.css`,
  `cooking.css`, `eating-out.css`). That design wins.
- Astryx is wired: `src/main.tsx` wraps the app in `<Theme theme={toteTheme}
  mode="light">`, and `src/app.css` imports Astryx's component CSS. The theme
  is `src/themes/tote/toteTheme.ts` (extends neutral, Dose colors/fonts/radii,
  Dose-style buttons). Keep its values in step with `src/tokens.css`.
- Cascade: `@layer reset, app, astryx-base, astryx-theme`. All Dose CSS is in
  the `app` layer, so Astryx components win where both target an element (the
  global `button` rule), and `src/prose-reset.css` hands plain h1-h6/p/small
  back to browser defaults so the theme's prose type doesn't restyle old
  screens. Wiring the theme changed no pixels on any existing screen.
- Screens moved to Astryx so far: the Pantry item list (rows in a Card/List,
  Used/Tossed buttons, Edit in a MoreMenu). Everything else is still Dose CSS.
- Do not rewrite other screens to follow the Astryx rules below (no div, no
  className, no CSS files) unless the person asks for that screen. New Astryx
  code should follow them and use theme tokens, never raw hex/px.
- Never ship the stock neutral look: anything visual goes through toteTheme.
- Use the local CLI: `npx astryx <cmd>` from `web/`.

<!-- ASTRYX:START -->
Astryx v0.7.26 · 179 components
CLI: run every command as `npx astryx <cmd>` (shown below as `astryx ...`).

SETUP (once, in app entry e.g. main.tsx) — without these, components render unstyled:
  import "@astryxdesign/core/reset.css";
  import "@astryxdesign/core/astryx.css";

WORKFLOW — start every page from a template, never from scratch:
1. `astryx build "<idea>"` — names the template to scaffold from and the parts it lacks.
2. `astryx template <name> <path>` — scaffold it; keep its frame, gap and padding; replace the content.
3. `astryx component <Name>` to read props before using one; `astryx template <Block>` prints a block example to read for a part it lacks. Astryx names differ from other libraries: buttons, badges, tokens and tabs take their text in `label` (Text, Heading and Link take children), booleans start with `is` or `has` (`isOpen`, `isDisabled`), and every input takes `value` and `onChange`.
Changing an existing page? Keep it: skip step 2 and add components inside its sections; read a block example when it helps.
Before you deliver a build, run `astryx doctor --built <dir>`; don't deliver it if it fails.
When asked to share a page as one file, run `astryx experimental export <page.tsx>`: the file opens anywhere and its controls work; `--reverse` gets the source back.

RULES:
- No <div> — components handle all layout and spacing.
- Read `astryx docs layout` before changing a template's frame.
- Dense data = rows (Table, List/Item), not Card-wrapped lists. Badge = counts only.
- Style with component props first, then the xstyle prop / StyleX tokens. No raw hex/px.
- Palettes and custom colors go through the theme, never :root overrides; so does a denser or roomier app, never gap and padding changes page by page. A change to one kind of part (the sidebar, its selected item, the gaps in a form) is a theme change too, not props on one page. Run `astryx theme add <slug>` to import; in code, extend an imported theme to customize it; `theme eject <slug>` only forks source. See `astryx docs theme`.
- SELF-CHECK: re-read the file; replace any className=, style={{…}}, raw <div>/<span>, imported .css/@apply, or hardcoded #hex/px with the component or the xstyle prop + a token.

`astryx help` lists every command. Key ones beyond the workflow:
  search "<query>"   find any component / hook / doc / template
  discover <words>   integrations you could add
  docs <topic>       getting-started, principles, tokens, theme … (`astryx docs` lists all)
  docs cli           commands and API reference
  docs authoring     build an integration package, and every field it holds
  upgrade --from <old version> --apply   run after a dependency bump
To remove this block, run `astryx init --remove-agents`, which removes it from the agent files at the project root and in the folder you run it in; from any other file it leaves, delete everything from ASTRYX:START to ASTRYX:END.
<!-- ASTRYX:END -->
