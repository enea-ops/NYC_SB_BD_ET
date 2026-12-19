// Original line illustrations for Tote & Table, drawn for this app.
// Strokes and fills come from CSS tokens (see .ill in styles.css); nothing here sets a colour.
import type { ReactNode } from "react";

export type IllName = "pantry" | "tote" | "recipes" | "table" | "pot" | "household" | "market" | "emptyShelf" | "emptyTote" | "takeout" | "drinks";

function Svg({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <svg className={`ill ${className}`} viewBox="0 0 240 192" role="img" aria-label={label}>
      <ellipse className="ill-shadow" cx="120" cy="176" rx="96" ry="8" />
      {children}
    </svg>
  );
}

/* A pantry shelf: three jars, a tin and a bottle */
function Pantry({ empty = false }: { empty?: boolean }) {
  return (
    <>
      <path className="ill-line" d="M20 150 H220 M28 150 V162 M212 150 V162" />
      <path className="ill-line" d="M20 56 H220" />
      {/* tall jar */}
      <g className="lift">
        <rect className="ill-fill-a ill-line" x="40" y="84" width="40" height="66" rx="8" />
        {!empty && <path className="ill-fill-b" d="M44 112 h32 v32 a4 4 0 0 1 -4 4 h-24 a4 4 0 0 1 -4 -4 z" />}
        {!empty && <path className="ill-thin" d="M50 120 l4 4 M62 116 l3 5 M56 132 l4 3 M66 134 l3 4" />}
        <rect className="ill-paper ill-line" x="46" y="96" width="28" height="12" rx="2" />
        <path className="ill-thin" d="M50 102 h20" />
        <rect className="ill-accent ill-line lid" x="38" y="76" width="44" height="10" rx="3" />
      </g>
      {/* squat jar */}
      <g className="lift lift-2">
        <rect className="ill-fill-a ill-line" x="92" y="108" width="38" height="42" rx="7" />
        {!empty && <circle className="ill-fill-c ill-line" cx="104" cy="134" r="6" />}
        {!empty && <circle className="ill-fill-c ill-line" cx="118" cy="138" r="6" />}
        {!empty && <circle className="ill-fill-c ill-line" cx="111" cy="126" r="6" />}
        <rect className="ill-paper ill-line lid" x="90" y="100" width="42" height="9" rx="3" />
      </g>
      {/* tin */}
      <g className="lift lift-3">
        <rect className="ill-paper ill-line" x="142" y="112" width="30" height="38" rx="3" />
        <rect className="ill-fill-c" x="142.75" y="122" width="28.5" height="16" />
        <path className="ill-line" d="M142 122 h30 M142 138 h30" />
        <ellipse className="ill-paper ill-line" cx="157" cy="112" rx="15" ry="3" />
      </g>
      {/* bottle */}
      <g className="lift lift-4">
        <path className="ill-fill-a ill-line" d="M186 150 v-46 c0 -8 8 -10 8 -18 v-10 h8 v10 c0 8 8 10 8 18 v46 z" />
        {!empty && <path className="ill-fill-b" d="M187 150 v-28 h22 v28 z" />}
        <rect className="ill-accent ill-line" x="193" y="70" width="10" height="7" rx="1.5" />
      </g>
      {/* herbs hanging from the top shelf */}
      <path className="ill-line" d="M150 56 v24" />
      <path className="ill-leaf ill-line" d="M150 80 c-8 4 -10 12 -6 18 c6 -2 10 -10 6 -18 z M150 80 c8 4 10 12 6 18 c-6 -2 -10 -10 -6 -18 z" />
    </>
  );
}

/* A canvas tote with a baguette, leeks and carrots */
function Tote({ empty = false }: { empty?: boolean }) {
  return (
    <>
      {!empty && (
        <g className="lift">
          <path className="ill-fill-c ill-line" d="M92 96 l-14 -66 c-1 -6 7 -8 9 -2 l17 68" />
          <path className="ill-thin" d="M84 52 l6 -2 M86 64 l6 -2 M89 76 l6 -2" />
          <path className="ill-leaf ill-line" d="M130 96 l8 -54 M138 42 c-6 -10 -2 -22 4 -26 M138 42 c4 -12 14 -16 20 -14 M138 42 c-10 -4 -18 0 -20 6" />
          <path className="ill-fill-d ill-line" d="M150 98 l14 -40 c2 -4 7 -3 6 2 l-10 40" />
          <path className="ill-leaf ill-line" d="M167 58 c-2 -8 2 -14 6 -16 M167 58 c4 -6 10 -6 14 -4" />
          <circle className="ill-accent ill-line" cx="114" cy="92" r="11" />
          <path className="ill-line" d="M114 81 c0 -4 2 -6 5 -7" />
        </g>
      )}
      {/* bag */}
      <path className="ill-paper ill-line" d="M60 96 h120 l-8 76 h-104 z" />
      <path className="ill-line handle" d="M84 96 c0 -34 28 -34 28 0 M128 96 c0 -34 28 -34 28 0" />
      <path className="ill-thin" d="M62 110 h116" />
      <rect className="ill-fill-a ill-line" x="96" y="124" width="48" height="26" rx="3" />
      <path className="ill-thin" d="M104 133 h32 M110 141 h20" />
    </>
  );
}

/* A recipe card on a stand, a bowl and a whisk */
function Recipes() {
  return (
    <>
      <g className="lift">
        <path className="ill-line" d="M58 164 l14 -22 M98 164 l-14 -22" />
        <rect className="ill-paper ill-line" x="40" y="40" width="80" height="104" rx="4" transform="rotate(-6 80 92)" />
        <g transform="rotate(-6 80 92)">
          <path className="ill-accent-line" d="M52 56 h40" />
          <path className="ill-thin" d="M52 70 h56 M52 80 h48 M52 90 h52 M52 104 h56 M52 114 h40 M52 124 h50" />
        </g>
      </g>
      {/* bowl */}
      <path className="ill-fill-a ill-line" d="M126 128 h88 c0 26 -18 40 -44 40 s-44 -14 -44 -40 z" />
      <ellipse className="ill-fill-b ill-line" cx="170" cy="128" rx="44" ry="7" />
      {/* whisk */}
      <g className="lift lift-2">
        <path className="ill-line" d="M196 126 l20 -70" />
        <rect className="ill-accent ill-line" x="211" y="38" width="8" height="24" rx="4" transform="rotate(16 215 50)" />
        <path className="ill-thin" d="M196 126 c-14 -12 -10 -36 4 -38 M196 126 c-6 -14 4 -34 12 -32 M196 126 c2 -16 14 -30 18 -26" />
      </g>
    </>
  );
}

/* A set place: plate, fork, knife and a glass, seen from the front */
function TablePlace() {
  return (
    <>
      <path className="ill-paper ill-line" d="M16 148 h208 l-12 12 h-184 z" />
      <path className="ill-line" d="M30 160 v16 M210 160 v16" />
      {/* plate with food */}
      <ellipse className="ill-paper ill-line" cx="112" cy="140" rx="54" ry="10" />
      <path className="ill-fill-a ill-line" d="M68 138 c4 -10 20 -14 44 -14 s40 4 44 14" />
      <g className="lift">
        <path className="ill-leaf ill-line" d="M96 128 c-4 -10 2 -18 10 -20 c2 8 -2 16 -10 20 z" />
        <circle className="ill-accent ill-line" cx="122" cy="122" r="7" />
        <circle className="ill-fill-c ill-line" cx="134" cy="128" r="5" />
      </g>
      {/* fork and knife */}
      <path className="ill-line" d="M44 146 v-44 M38 102 v14 c0 6 12 6 12 0 v-14 M44 102 v12" />
      <path className="ill-line" d="M180 146 v-46 c8 4 10 18 4 28 h-4" />
      {/* glass */}
      <g className="lift lift-2">
        <path className="ill-fill-c ill-line" d="M196 146 l-4 -48 h24 l-4 48 z" />
        <path className="ill-thin" d="M194 116 h20" />
      </g>
    </>
  );
}

/* A pot on a ring, lid lifting, steam rising */
function Pot() {
  return (
    <>
      <path className="ill-line" d="M54 164 h132 M70 164 l6 -10 h88 l6 10" />
      <path className="ill-fill-a ill-line" d="M66 100 h108 v42 c0 8 -6 12 -14 12 h-80 c-8 0 -14 -4 -14 -12 z" />
      <path className="ill-line" d="M66 112 h-12 M174 112 h12" />
      <path className="ill-thin" d="M66 124 h108" />
      <g className="lift lid">
        <path className="ill-accent ill-line" d="M62 92 c4 -14 26 -20 58 -20 s54 6 58 20 z" />
        <rect className="ill-paper ill-line" x="112" y="62" width="16" height="10" rx="3" />
      </g>
      <g className="steam">
        <path className="ill-thin" d="M92 58 c-8 -8 6 -14 -2 -24 M120 50 c-8 -8 6 -14 -2 -24 M148 58 c-8 -8 6 -14 -2 -24" />
      </g>
      {/* a sprig and a tomato beside it */}
      <path className="ill-leaf ill-line" d="M196 160 c-2 -14 6 -24 16 -26 c0 12 -6 22 -16 26 z" />
      <circle className="ill-fill-b ill-line" cx="36" cy="152" r="12" />
      <path className="ill-line" d="M36 140 c2 -4 6 -5 9 -4" />
    </>
  );
}

/* A round table with four chairs, seen from above at an angle */
function Household() {
  return (
    <>
      <g className="lift">
        <rect className="ill-fill-c ill-line" x="40" y="62" width="34" height="28" rx="6" />
        <rect className="ill-fill-c ill-line" x="166" y="62" width="34" height="28" rx="6" />
        <rect className="ill-fill-c ill-line" x="40" y="128" width="34" height="28" rx="6" />
        <rect className="ill-fill-c ill-line" x="166" y="128" width="34" height="28" rx="6" />
      </g>
      <ellipse className="ill-paper ill-line" cx="120" cy="108" rx="70" ry="40" />
      <ellipse className="ill-paper ill-line" cx="120" cy="104" rx="70" ry="40" />
      <ellipse className="ill-fill-a ill-line" cx="96" cy="98" rx="14" ry="7" />
      <ellipse className="ill-fill-a ill-line" cx="146" cy="98" rx="14" ry="7" />
      <ellipse className="ill-fill-a ill-line" cx="120" cy="120" rx="14" ry="7" />
      <g className="lift lift-2">
        <path className="ill-fill-b ill-line" d="M110 92 c0 -16 20 -16 20 0 z" />
        <path className="ill-leaf ill-line" d="M120 78 c-6 -6 -4 -14 2 -16 c2 6 0 12 -2 16 z" />
        <circle className="ill-accent ill-line" cx="120" cy="90" r="4" />
      </g>
    </>
  );
}

/* A market stall with a striped awning and crates of produce */
function Market() {
  return (
    <>
      <path className="ill-line" d="M40 172 V60 M200 172 V60" />
      <path className="ill-paper ill-line" d="M28 40 h184 l-8 24 h-168 z" />
      <path className="ill-accent" d="M52 40 h24 l-4 24 h-24 z M100 40 h24 l-1 24 h-24 z M148 40 h24 l2 24 h-24 z M196 40 h16 l-8 24 h-12 z" />
      <path className="ill-line" d="M28 40 h184 l-8 24 h-168 z" />
      <path className="ill-line" d="M36 64 c6 8 18 8 24 0 c6 8 18 8 24 0 c6 8 18 8 24 0 c6 8 18 8 24 0 c6 8 18 8 24 0 c6 8 18 8 24 0 c6 8 18 8 24 0" />
      <rect className="ill-paper ill-line" x="40" y="132" width="160" height="40" />
      <path className="ill-thin" d="M40 145 h160 M40 158 h160 M93 132 v40 M147 132 v40" />
      <g className="lift">
        <circle className="ill-fill-b ill-line" cx="56" cy="124" r="9" /><circle className="ill-fill-b ill-line" cx="74" cy="125" r="9" /><circle className="ill-fill-b ill-line" cx="65" cy="112" r="9" />
      </g>
      <g className="lift lift-2">
        <path className="ill-leaf ill-line" d="M104 132 c0 -16 8 -24 16 -24 s16 8 16 24 z" />
        <path className="ill-thin" d="M112 116 c4 4 4 10 2 16 M128 116 c-4 4 -4 10 -2 16" />
      </g>
      <g className="lift lift-3">
        <ellipse className="ill-fill-c ill-line" cx="162" cy="124" rx="10" ry="8" /><ellipse className="ill-fill-c ill-line" cx="184" cy="124" rx="10" ry="8" /><ellipse className="ill-fill-c ill-line" cx="173" cy="113" rx="10" ry="8" />
      </g>
      <rect className="ill-paper ill-line" x="98" y="80" width="44" height="22" rx="3" transform="rotate(-4 120 91)" />
      <path className="ill-thin" d="M106 89 h28 M110 95 h20" transform="rotate(-4 120 91)" />
    </>
  );
}

/* A takeout night: a folded paper carton with chopsticks, a lidded cup and a paper bag with its receipt */
function Takeout() {
  return (
    <>
      {/* paper bag, folded top, receipt stapled on */}
      <g className="lift lift-3">
        <path className="ill-fill-c ill-line" d="M150 72 h58 l6 100 h-70 z" />
        <path className="ill-line" d="M150 72 l4 -10 h50 l4 10" />
        <path className="ill-thin" d="M160 84 h40" />
        <path className="ill-paper ill-line" d="M168 96 h30 v52 l-5 -4 l-5 4 l-5 -4 l-5 4 l-5 -4 l-5 4 z" />
        <path className="ill-thin" d="M174 108 h18 M174 116 h12 M174 124 h18 M174 134 h10" />
      </g>
      {/* carton */}
      <g className="lift">
        <path className="ill-paper ill-line" d="M46 100 l12 72 h60 l12 -72 z" />
        <path className="ill-fill-a ill-line" d="M40 100 h96 l-8 -18 h-80 z" />
        <path className="ill-line" d="M70 82 c0 -22 36 -22 36 0" />
        <path className="ill-accent" d="M58 122 h60 v10 h-60 z" />
        <path className="ill-line" d="M54 122 h68 M56 132 h64" />
      </g>
      {/* chopsticks resting in the carton */}
      <g className="lift lift-2">
        <path className="ill-line" d="M98 90 L134 30" />
        <path className="ill-line" d="M106 92 L144 36" />
        <path className="ill-leaf ill-line" d="M60 84 c-4 -10 2 -18 10 -18 c0 8 -4 14 -10 18 z" />
      </g>
      {/* cup with lid and straw */}
      <g className="lift lift-2">
        <path className="ill-fill-b ill-line" d="M18 118 h30 l-4 54 h-22 z" />
        <rect className="ill-paper ill-line" x="15" y="110" width="36" height="8" rx="3" />
        <path className="ill-line" d="M36 110 l6 -22 h8" />
      </g>
    </>
  );
}

/* Drinks: a pitcher of lemonade with lemon slices, a wine glass and a tumbler with a mint sprig */
function Drinks() {
  return (
    <>
      <path className="ill-line" d="M20 170 H220" />
      {/* pitcher */}
      <g className="lift">
        <path className="ill-paper ill-line" d="M40 60 h52 l-4 10 c6 20 8 60 4 100 h-48 c-4 -40 -2 -80 4 -100 z" />
        <path className="ill-fill-b" d="M45 96 h44 c2 22 2 46 0 68 h-44 c-2 -22 -2 -46 0 -68 z" />
        <path className="ill-line" d="M45 96 h44" />
        <path className="ill-line" d="M92 74 c18 0 22 10 22 26 c0 18 -8 28 -22 32" />
        <path className="ill-line" d="M40 60 l-8 -6" />
        <circle className="ill-accent ill-line" cx="58" cy="124" r="9" />
        <path className="ill-thin" d="M58 115 v18 M49 124 h18 M52 118 l12 12 M64 118 l-12 12" />
        <circle className="ill-accent ill-line" cx="76" cy="146" r="8" />
        <path className="ill-thin" d="M76 138 v16 M68 146 h16" />
      </g>
      {/* wine glass */}
      <g className="lift lift-2">
        <path className="ill-paper ill-line" d="M128 70 h32 c2 26 -4 44 -16 46 c-12 -2 -18 -20 -16 -46 z" />
        <path className="ill-fill-c" d="M130 92 h28 c-2 14 -7 22 -14 24 c-7 -2 -12 -10 -14 -24 z" />
        <path className="ill-line" d="M130 92 h28" />
        <path className="ill-line" d="M144 116 v42 M130 168 c0 -6 28 -6 28 0 z" />
      </g>
      {/* tumbler with mint */}
      <g className="lift lift-3">
        <path className="ill-paper ill-line" d="M172 108 h40 l-5 62 h-30 z" />
        <path className="ill-fill-a" d="M174 128 h36 l-3 40 h-30 z" />
        <rect className="ill-paper ill-line" x="180" y="134" width="10" height="10" rx="2" />
        <rect className="ill-paper ill-line" x="194" y="146" width="10" height="10" rx="2" />
        <path className="ill-line" d="M198 108 l10 -30 h8" />
        <path className="ill-leaf ill-line" d="M178 106 c-6 -10 0 -20 10 -20 c0 10 -4 16 -10 20 z" />
        <path className="ill-leaf ill-line" d="M186 104 c2 -10 12 -14 18 -10 c-4 8 -10 12 -18 10 z" />
      </g>
    </>
  );
}

const LABELS: Record<IllName, string> = {
  pantry: "A pantry shelf with jars, a tin and a bottle",
  tote: "A canvas tote with a baguette, leeks and carrots",
  recipes: "A recipe card on a stand beside a bowl and a whisk",
  table: "A place set with a plate, fork, knife and glass",
  pot: "A pot on the stove with its lid lifting",
  household: "A round table set with four chairs",
  market: "A market stall with a striped awning and crates of produce",
  emptyShelf: "An empty pantry shelf",
  emptyTote: "An empty tote bag",
  takeout: "A takeout carton with chopsticks, a cup and a paper bag with its receipt",
  drinks: "A pitcher of lemonade beside a wine glass and a tumbler with mint",
};

export default function Illustration({ name, className = "" }: { name: IllName; className?: string }) {
  const body = {
    pantry: <Pantry />, tote: <Tote />, recipes: <Recipes />, table: <TablePlace />, pot: <Pot />,
    household: <Household />, market: <Market />, emptyShelf: <Pantry empty />, emptyTote: <Tote empty />, takeout: <Takeout />, drinks: <Drinks />,
  }[name];
  return <Svg label={LABELS[name]} className={className}>{body}</Svg>;
}
