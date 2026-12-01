import React from "react";
import { AbsoluteFill, staticFile, useCurrentFrame } from "remotion";
import { blinkAt, Captions, clamp01, eio, eout, Figure, FigureProps, INK, keys, lerp, mix, pop, ramp, rnd, ShotDef, Shots, Soundtrack, VH, VW } from "./kit";
import { CHUNKS, VOICE_END, WORDS } from "./words";

// "Why Some People Hate Asking for Help" (9:16, ~94 s, human behaviour explainer). 1080x1920 canvas, rendered without --scale.
// Narration: the user's own recording (90.9 s), aligned word by word to the script with pocketsphinx (films/asking-for-help/tools/align.py),
// muxed at +15 frames. Every idea is acted out; the only text besides plain subtitles is the floor plate "4" on the stairwell wall.
// 9:16 layout (visual-grammar §10): ground ≈ y 1500, subtitles at y 1360, top 120 px and bottom 300 px kept free of key action.
// Key frames (composition): "six heavy boxes" 40–67 · "four floors" 95–108 · "neighbor" 151 · "holding the door" 214–228 ·
// "could ask" 269–277 · "don't" 333 · "all six" 382–393 · "two trips" 451–459 · "Why" 501 · "three little stories" 589–611 ·
// "Story one" 652 · "bother" 701 · "sighing" 767 · "clock" 812 · "Story two" 854 · "weak" 911 · "can't handle" 1000–1010 ·
// "Story three" 1071 · "no" 1121 · "awkward" 1185 · "scientists" 1240 · "tested" 1266 · "strangers" 1377 · "favors" 1417 ·
// "guessed" 1457 · "twice" 1502 · "really did" 1551–1565 · "said yes" 1621–1627 · "helped" 1741 · "happier" 1758 · "less bothered" 1789–1798 ·
// "expected" 1837 · "weak story" 1888–1905 · "advice" 1968 · "hard" 2000 · "smarter" 2073 · "not weaker" 2101–2105 ·
// "sigh" 2191 · "no" 2227 · "weird look" 2261–2275 · "yes" 2356 · "smile" 2388 · "respect" 2429 · "hands are full" 2500–2509 ·
// "Can you help me out?" 2599–2616 · "So..." 2653 · "carrying alone?" 2703–2719 · voice ends 2736.
// Facts: Flynn & Lake (2008, JPSP) — askers underestimated compliance, expecting to ask about twice as many people as needed;
// Zhao & Epley (2022, Psychological Science) — helpers felt more positive and less inconvenienced than askers predicted;
// Brooks, Gino & Schweitzer (2015, Management Science) — asking for advice on a hard task raised perceived competence.

export const FILM_FRAMES = VOICE_END + 90;

// palette: night-navy interiors, ONE warm motivated light per shot; the hero's mustard sweater is the hero colour
const NIGHT = "#121828", WALL = "#1b2338", WALL_LINE = "#212a43", STEP = "#262f4a", STEP_TOP = "#323c5e", RAIL = "#0c101c";
const WARM = "#ffd79a", DOORLIGHT = "#ffcf86";
const YOU = "#e3a83b", NEIGH = "#c7607a", COWORK = "#6a55a8", HELPER = "#4f9a78";
const MUTED = ["#6b7488", "#7a6f86", "#5f7a82", "#86786a", "#6f7d6a", "#7d6a72", "#68708f", "#8a7d66", "#5e6e7a", "#7b7280"];
const BOX = "#c99a5e", BOX_D = "#9f7542", TAPE = "#e6cf9c";
const BUBBLE = "#232c47", BUBBLE_IN = "#2c3758";
const G = 1500; // ground line

// ---------- camera: frame a world point at a zoom, never showing past the canvas edges (Shots adds the slow push) ----------
const Cam: React.FC<{ cx: number; cy: number; z: number; children: React.ReactNode }> = ({ cx, cy, z, children }) => {
  const hw = VW / (2 * z), hh = VH / (2 * z);
  const x = z >= 1 ? Math.min(VW - hw, Math.max(hw, cx)) : VW / 2, y = z >= 1 ? Math.min(VH - hh, Math.max(hh, cy)) : VH / 2;
  return <g transform={`translate(${VW / 2} ${VH / 2}) scale(${z}) translate(${-x} ${-y})`}>{children}</g>;
};

// ---------- atmosphere ----------
const Dust: React.FC<{ f: number; n?: number; x?: number; y?: number; w?: number; h?: number; color?: string }> = ({ f, n = 40, x = 0, y = 0, w = VW, h = VH, color = WARM }) => (
  <g>
    {Array.from({ length: n }).map((_, i) => {
      const r1 = rnd(`d${i}a`), r2 = rnd(`d${i}b`), r3 = rnd(`d${i}c`);
      const px = x + ((r1 * w + f * (0.25 + r3 * 0.5)) % w);
      const py = y + ((r2 * h - f * (0.15 + r1 * 0.35) + h * 10) % h);
      return <circle key={i} cx={px} cy={py} r={1.6 + r3 * 2.6} fill={color} opacity={0.12 + 0.25 * Math.abs(Math.sin(f * 0.03 + i))} />;
    })}
  </g>
);
const Cone: React.FC<{ x: number; y: number; w1: number; w2: number; h: number; op?: number; color?: string }> = ({ x, y, w1, w2, h, op = 1, color = "warm" }) => (
  <g style={{ mixBlendMode: "screen" }} opacity={op}>
    <path d={`M ${x - w1 / 2},${y} L ${x + w1 / 2},${y} L ${x + w2 / 2},${y + h} L ${x - w2 / 2},${y + h} Z`} fill={`url(#${color}Cone)`} />
    <ellipse cx={x} cy={y + h} rx={w2 * 0.6} ry={w2 * 0.09} fill={`url(#${color}Pool)`} />
  </g>
);

// ---------- props ----------
const Box: React.FC<{ x: number; y: number; w?: number; h?: number; rot?: number }> = ({ x, y, w = 112, h = 64, rot = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`}>
    <rect x={-w / 2} y={-h} width={w} height={h} rx={5} fill={BOX} stroke={INK} strokeWidth={5} />
    <rect x={-w / 2 + 5} y={-h + 4} width={w - 10} height={10} fill={BOX_D} opacity={0.5} />
    <rect x={-9} y={-h} width={18} height={h} fill={TAPE} opacity={0.85} />
    <path d={`M ${-w / 2},${-h} L ${w / 2},${-h}`} stroke={INK} strokeWidth={5} />
  </g>
);
const Stack: React.FC<{ x: number; y: number; n: number; sway?: number; s?: number }> = ({ x, y, n, sway = 0, s = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {Array.from({ length: n }).map((_, i) => (
      <Box key={i} x={(rnd(`bx${i}`) - 0.5) * 14 + sway * i * 2.2} y={-i * 62} rot={(rnd(`br${i}`) - 0.5) * 5 + sway * i * 0.6} />
    ))}
  </g>
);

type P = Partial<FigureProps> & { x: number; y: number };
const You: React.FC<P> = (p) => <Figure coat={YOU} hair="tuft" {...p} />;
const Neighbor: React.FC<P> = (p) => <Figure coat={NEIGH} hair="bun" hairColor="#5a3b33" {...p} />;
const Coworker: React.FC<P> = (p) => <Figure coat={COWORK} hair="none" glasses {...p} />;
const Helper: React.FC<P> = (p) => <Figure coat={HELPER} hair="tuft" scarf="#2e5a49" {...p} />;
// carrying a stack: arms forward, forearms up, the stack held in front of the chest
const Carrier: React.FC<P & { n: number; who?: React.FC<P>; sway?: number }> = ({ n, who = You, sway = 0, ...p }) => {
  const s = p.s ?? 1, fc = p.facing ?? 1;
  const Who = who;
  return (
    <g>
      <Who {...p} armL={62} elbowL={-62} armR={62} elbowR={-62} />
      {n > 0 && <Stack x={p.x + fc * 92 * s} y={p.y - 150 * s} n={n} sway={sway} s={s} />}
    </g>
  );
};

// thought bubble: a dark cloud with a trail of puffs pointing to (tx, ty); children drawn inside (clipped)
const Bubble: React.FC<{ x: number; y: number; w: number; h: number; tx: number; ty: number; k: number; id: string; children?: React.ReactNode }> = ({ x, y, w, h, tx, ty, k, id, children }) => {
  if (k <= 0.001) return null;
  const lobes = 9;
  const pts = Array.from({ length: lobes }).map((_, i) => {
    const a = (i / lobes) * Math.PI * 2;
    return [x + Math.cos(a) * w * 0.46, y + Math.sin(a) * h * 0.4, Math.min(w, h) * (0.26 + 0.05 * Math.sin(i * 2.3))] as const;
  });
  return (
    <g transform={`translate(${x} ${y}) scale(${k}) translate(${-x} ${-y})`}>
      {[0.25, 0.45, 0.65].map((t, i) => (
        <circle key={i} cx={lerp(tx, x, t * 0.85)} cy={lerp(ty, y + h * 0.4, t * 0.85)} r={10 + i * 9} fill={BUBBLE} stroke={INK} strokeWidth={5} />
      ))}
      <defs><clipPath id={`clip-${id}`}><ellipse cx={x} cy={y} rx={w * 0.47} ry={h * 0.42} /></clipPath></defs>
      {pts.map(([cx, cy, r], i) => <circle key={i} cx={cx} cy={cy} r={r} fill={BUBBLE} stroke={INK} strokeWidth={6} />)}
      <ellipse cx={x} cy={y} rx={w * 0.5} ry={h * 0.44} fill={BUBBLE} />
      <ellipse cx={x} cy={y} rx={w * 0.47} ry={h * 0.42} fill={BUBBLE_IN} />
      <g clipPath={`url(#clip-${id})`}>{children}</g>
    </g>
  );
};
const Puff: React.FC<{ x: number; y: number; t: number }> = ({ x, y, t }) => {
  if (t <= 0 || t >= 1) return null;
  return <g opacity={Math.sin(t * Math.PI) * 0.8}>{[0, 1, 2].map((i) => <circle key={i} cx={x + t * 60 + i * 18} cy={y - t * 30 - i * 6} r={10 + i * 5 + t * 10} fill="#cfd6e6" />)}</g>;
};
const Watch: React.FC = () => <g><circle r={11} fill="#e9e3d6" stroke={INK} strokeWidth={4} /><path d="M 0,0 L 0,-7 M 0,0 L 5,2" stroke={INK} strokeWidth={2.5} /></g>;
const Clipboard: React.FC = () => <g transform="rotate(-12)"><rect x={-28} y={-62} width={56} height={74} rx={5} fill="#c9b48e" stroke={INK} strokeWidth={4.5} /><rect x={-20} y={-52} width={40} height={52} fill="#f4efe4" /><path d="M -14,-40 h 26 M -14,-30 h 22 M -14,-20 h 26" stroke="#8a8f9c" strokeWidth={3} /></g>;
const InstantCam: React.FC<{ flash?: number }> = ({ flash = 0 }) => (
  <g transform="translate(6 -26)">
    <rect x={-40} y={-30} width={80} height={56} rx={9} fill="#e9e3d6" stroke={INK} strokeWidth={5} />
    <circle cx={8} cy={0} r={16} fill="#2b3346" stroke={INK} strokeWidth={4} />
    <rect x={-32} y={-24} width={14} height={9} fill={flash > 0 ? "#fffbe6" : "#9aa3b8"} />
  </g>
);
const Bulb: React.FC<{ x: number; y: number; on: number; s?: number }> = ({ x, y, on, s = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {on > 0 && <circle r={90} fill="url(#bulbGlow)" opacity={on} />}
    <path d="M -26,0 A 34 34 0 1 1 26,0 L 16,26 L -16,26 Z" fill={mix("#4a5170", "#ffe7a3", on)} stroke={INK} strokeWidth={5} strokeLinejoin="round" />
    <rect x={-16} y={26} width={32} height={18} rx={3} fill="#9aa3b8" stroke={INK} strokeWidth={4} />
  </g>
);
const Jar: React.FC<{ x: number; y: number; children?: React.ReactNode }> = ({ x, y, children }) => (
  <g transform={`translate(${x} ${y})`}>
    <g>{children}</g>
    <rect x={-85} y={-230} width={170} height={230} rx={24} fill="#a8d4ff" opacity={0.14} stroke="#cfe6ff" strokeWidth={5} />
    <rect x={-72} y={-254} width={144} height={28} rx={8} fill="#5b6378" stroke={INK} strokeWidth={5} />
    <path d="M -62,-200 q -8,74 0,156" stroke="#e9f4ff" strokeWidth={8} opacity={0.35} fill="none" strokeLinecap="round" />
  </g>
);

// ---------- set 1: the stairwell, steep for the tall frame; the neighbour's door on the top landing ----------
const SX0 = 40, SY0 = G, SX1 = 860, SY1 = 780, NSTEP = 12;
const SW = (SX1 - SX0) / NSTEP, SH = (SY0 - SY1) / NSTEP;
const stairY = (x: number) => (x <= SX0 ? SY0 : x >= SX1 ? SY1 : SY0 - ((x - SX0) / SW) * SH);
const onStairs = (x: number) => stairY(x) - 2;
const DOOR_X = 985, DOOR_W = 150, DOOR_H = 330;
const Stairwell: React.FC<{ f: number; doorOpen?: number; plate?: number; blur?: boolean }> = ({ f, doorOpen = 1, plate = 0, blur }) => {
  let steps = `M 0,${VH} L 0,${SY0} L ${SX0},${SY0}`;
  for (let i = 0; i < NSTEP; i++) steps += ` L ${SX0 + i * SW},${SY0 - (i + 1) * SH} L ${SX0 + (i + 1) * SW},${SY0 - (i + 1) * SH}`;
  steps += ` L ${VW},${SY1} L ${VW},${VH} Z`;
  const flick = 0.92 + 0.08 * Math.sin(f * 0.21) * Math.sin(f * 0.077);
  return (
    <g filter={blur ? "url(#dof)" : undefined}>
      <rect width={VW} height={VH} fill="url(#wallGrad)" />
      {Array.from({ length: 10 }).map((_, i) => <rect key={i} x={i * 120} y={0} width={4} height={VH} fill={WALL_LINE} />)}
      {/* wall lamp: the one warm light */}
      <rect x={398} y={300} width={64} height={22} rx={6} fill="#2c3550" stroke={INK} strokeWidth={5} />
      <path d="M 390,322 L 470,322 L 450,362 L 410,362 Z" fill="#ffe4b0" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
      <Cone x={430} y={362} w1={70} w2={820} h={1130} op={0.55 * flick} />
      {/* top landing: the neighbour's door, light spilling out */}
      <rect x={DOOR_X - DOOR_W / 2 - 14} y={SY1 - DOOR_H - 14} width={DOOR_W + 28} height={DOOR_H + 14} fill="#151b2c" stroke={INK} strokeWidth={6} />
      <rect x={DOOR_X - DOOR_W / 2} y={SY1 - DOOR_H} width={DOOR_W} height={DOOR_H} fill={mix("#0b0f1a", DOORLIGHT, doorOpen)} />
      <path d={`M ${DOOR_X - DOOR_W / 2},${SY1 - DOOR_H} L ${DOOR_X - DOOR_W / 2 - DOOR_W * 0.55 * doorOpen},${SY1 - DOOR_H + 26} L ${DOOR_X - DOOR_W / 2 - DOOR_W * 0.55 * doorOpen},${SY1 + 4} L ${DOOR_X - DOOR_W / 2},${SY1} Z`} fill="#3b2f2a" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
      <g style={{ mixBlendMode: "screen" }} opacity={0.5 * doorOpen}>
        <path d={`M ${DOOR_X - DOOR_W / 2},${SY1} L ${DOOR_X + DOOR_W / 2},${SY1} L ${DOOR_X + 20},${SY1 + 220} L ${DOOR_X - 420},${SY1 + 220} Z`} fill="url(#warmPool)" />
      </g>
      {/* floor plate: the only in-scene text */}
      <g transform={`translate(780 ${SY1 - 250}) scale(${pop(plate, 0)})`} opacity={clamp01(plate)}>
        <rect x={-34} y={-40} width={68} height={80} rx={8} fill="#d9d2c2" stroke={INK} strokeWidth={5} />
        <text x={0} y={22} textAnchor="middle" fontFamily="Inter" fontWeight={800} fontSize={58} fill={INK}>4</text>
      </g>
      <path d={steps} fill={STEP} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      {Array.from({ length: NSTEP }).map((_, i) => <rect key={i} x={SX0 + i * SW} y={SY0 - (i + 1) * SH} width={SW} height={7} fill={STEP_TOP} />)}
      <rect x={SX1} y={SY1} width={VW - SX1} height={7} fill={STEP_TOP} />
      {Array.from({ length: 6 }).map((_, i) => { const x = SX0 + 40 + i * 2 * SW; return <rect key={i} x={x} y={stairY(x) - 190} width={9} height={190} fill={RAIL} />; })}
      <path d={`M ${SX0 - 40},${SY0 - 190} L ${SX1 + 30},${SY1 - 190}`} stroke={RAIL} strokeWidth={14} strokeLinecap="round" />
    </g>
  );
};

// ---------- set 2: lab bench (lamp above, three jars on the bench) ----------
const BENCH = 1150;
const Lab: React.FC<{ f: number }> = ({ f }) => (
  <g>
    <rect width={VW} height={VH} fill="url(#wallGrad)" />
    {Array.from({ length: 8 }).map((_, i) => <rect key={i} x={40 + (i % 4) * 255} y={300 + Math.floor(i / 4) * 260} width={190} height={200} rx={10} fill="#1f2840" stroke="#161d30" strokeWidth={6} />)}
    <rect x={300} y={160} width={480} height={26} rx={8} fill="#2c3550" stroke={INK} strokeWidth={5} />
    <Cone x={540} y={186} w1={300} w2={1100} h={960} op={0.5} color="cool" />
    <rect x={0} y={BENCH + 60} width={VW} height={VH - BENCH} fill="#151b2b" />
    <rect x={40} y={BENCH} width={1000} height={60} rx={10} fill="#3a4466" stroke={INK} strokeWidth={6} />
    <Dust f={f} n={30} color="#cfe6ff" />
  </g>
);

// ---------- set 3: the street at dusk ----------
const Street: React.FC<{ f: number; blur?: boolean }> = ({ f, blur }) => (
  <g filter={blur ? "url(#dof)" : undefined}>
    <rect width={VW} height={VH} fill="url(#duskGrad)" />
    {[[-40, 520, 330], [270, 300, 300], [560, 620, 260], [800, 400, 320]].map(([x, top, w], i) => (
      <g key={i}>
        <rect x={x} y={top} width={w} height={G - top} fill={i % 2 ? "#1a2034" : "#161b2d"} />
        {Array.from({ length: 12 }).map((_, j) => <rect key={j} x={x + 30 + (j % 3) * (w / 3.2)} y={top + 50 + Math.floor(j / 3) * 130} width={44} height={60} fill={rnd(`w${i}${j}`) > 0.6 ? "#f6c56f" : "#232a40"} opacity={0.85} />)}
      </g>
    ))}
    <rect x={0} y={G} width={VW} height={VH - G} fill="#202638" />
    <rect x={0} y={G} width={VW} height={8} fill="#2d3550" />
    <rect x={860} y={560} width={14} height={940} fill={RAIL} />
    <path d="M 867,560 q 0,-60 -70,-60 l -40,0" stroke={RAIL} strokeWidth={14} fill="none" />
    <path d="M 720,500 L 800,500 L 785,532 L 735,532 Z" fill="#ffe4b0" stroke={INK} strokeWidth={5} />
    <Cone x={760} y={532} w1={60} w2={980} h={968} op={0.6} />
    <Dust f={f} n={35} />
  </g>
);

// ---------- set 4: a park at night (bench + lamp) ----------
const Park: React.FC<{ f: number; blur?: boolean }> = ({ f, blur }) => (
  <g filter={blur ? "url(#dof)" : undefined}>
    <rect width={VW} height={VH} fill="url(#parkGrad)" />
    {[[90, 820, 240], [1000, 760, 260]].map(([x, y, r], i) => (
      <g key={i}><rect x={x - 14} y={y} width={28} height={G - y} fill="#0f1420" /><circle cx={x} cy={y - r * 0.4} r={r} fill="#142235" /><circle cx={x + r * 0.5} cy={y - r * 0.1} r={r * 0.7} fill="#162839" /></g>
    ))}
    <rect x={0} y={G} width={VW} height={VH - G} fill="#162232" />
    <rect x={533} y={560} width={14} height={940} fill={RAIL} />
    <circle cx={540} cy={542} r={30} fill="#ffe4b0" stroke={INK} strokeWidth={5} />
    <Cone x={540} y={570} w1={60} w2={1000} h={930} op={0.6} />
    <g transform={`translate(540 ${G})`}><rect x={-170} y={-90} width={340} height={22} rx={6} fill="#4a3a30" stroke={INK} strokeWidth={5} /><rect x={-170} y={-170} width={340} height={20} rx={6} fill="#4a3a30" stroke={INK} strokeWidth={5} /><rect x={-150} y={-68} width={16} height={68} fill={RAIL} /><rect x={134} y={-68} width={16} height={68} fill={RAIL} /></g>
    <Dust f={f} n={30} />
  </g>
);

// ---------- set 5: office at night (desk + desk lamp behind the characters) ----------
const DESK_Y = 1230;
const Office: React.FC<{ f: number; lamp?: number; blur?: boolean }> = ({ f, lamp = 1, blur }) => (
  <g filter={blur ? "url(#dof)" : undefined}>
    <rect width={VW} height={VH} fill="url(#wallGrad)" />
    <rect x={120} y={300} width={840} height={520} fill="#0f1526" stroke="#232c45" strokeWidth={10} />
    {Array.from({ length: 14 }).map((_, i) => <rect key={i} x={160 + (i % 7) * 112} y={360 + Math.floor(i / 7) * 220} width={46} height={110} fill={rnd(`o${i}`) > 0.55 ? "#f6c56f" : "#1c2440"} opacity={0.6} />)}
    <rect x={0} y={1440} width={VW} height={VH - 1440} fill="#151b2b" />
    <rect x={60} y={DESK_Y} width={960} height={44} rx={8} fill="#5a4636" stroke={INK} strokeWidth={6} />
    <rect x={100} y={DESK_Y + 44} width={26} height={220} fill="#3a2d24" /><rect x={954} y={DESK_Y + 44} width={26} height={220} fill="#3a2d24" />
    <path d={`M 880,${DESK_Y} l 50,-8 l 30,-240 l -110,-56`} stroke={INK} strokeWidth={12} fill="none" strokeLinejoin="round" />
    <path d={`M 800,${DESK_Y - 330} l 120,38 l -38,66 l -120,-38 z`} fill="#2f6a5a" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
    <Cone x={760} y={DESK_Y - 266} w1={80} w2={700} h={266} op={0.75 * lamp} />
    <Dust f={f} n={25} />
  </g>
);
const Knot: React.FC<{ x: number; y: number; f: number; s?: number }> = ({ x, y, f, s = 1 }) => {
  let d = "";
  for (let i = 0; i < 40; i++) { const a = i * 1.7 + f * 0.01, r = 50 + 40 * Math.sin(i * 0.9); d += `${i ? "L" : "M"} ${Math.cos(a) * r},${-70 + Math.sin(a) * r * 0.75} `; }
  return <g transform={`translate(${x} ${y}) scale(${s})`}><path d={d} stroke="#d9584a" strokeWidth={9} fill="none" strokeLinejoin="round" /><path d={d} stroke={INK} strokeWidth={3} fill="none" opacity={0.4} /></g>;
};

// the big story cloud used by the three stories: fills the upper 2/3 of the frame, its trail points at you below
const BX = 540, BY = 720, BW = 1000, BH = 1060, BG_ = 1080; // cloud centre, size; ground line inside the cloud
const StoryBubble: React.FC<{ id: string; k: number; children?: React.ReactNode }> = ({ id, k, children }) => (
  <Bubble id={id} x={BX} y={BY} w={BW} h={BH} tx={200} ty={1330} k={k}>{children}</Bubble>
);
// you, big and low in the frame, under the cloud
const YouBelow: React.FC<{ F: number; mood: FigureProps["mood"]; sweat?: number }> = ({ F, mood, sweat = 0 }) => (
  <Carrier n={6} x={170} y={2080} s={1.45} mood={mood} sweat={sweat} look={[14, -18]} blink={blinkAt(F, 1)} sway={Math.sin(F * 0.12)} />
);

// ---------- shots ----------
const SHOTS: ShotDef[] = [
  // 1 · wide: you at the bottom of four flights with six boxes; the floor plate "4" pops on "four floors"
  { from: 0, to: 145, z0: 1.0, z1: 1.06, render: (f) => {
    const F = f, x = lerp(110, 260, eio(ramp(F, 20, 140)));
    return (
      <Cam cx={540} cy={960} z={1}>
        <Stairwell f={F} plate={ramp(F, 95, 110)} />
        <Neighbor x={DOOR_X - 20} y={SY1} s={0.85} facing={-1} armR={78} elbowR={-10} look={[-8, 10]} blink={blinkAt(F, 2)} />
        <Carrier n={6} x={x} y={onStairs(x)} s={0.9} mood="worried" walk={F > 20 ? F * 0.22 : 0} sway={Math.sin(F * 0.12) * 1.2} blink={blinkAt(F, 1)} look={[8, -12]} />
        <Dust f={F} n={45} />
      </Cam>
    );
  } },
  // 2 · up the stairs: your neighbour is right there, holding the door
  { from: 145, to: 262, z0: 1.0, z1: 1.07, render: (f) => {
    const F = f + 145, open = keys(F, [[145, 0.6], [214, 1]]);
    return (
      <Cam cx={760} cy={760} z={1.45}>
        <Stairwell f={F} doorOpen={open} plate={1} />
        <Neighbor x={DOOR_X - 30} y={SY1} s={0.9} facing={-1} armR={keys(F, [[200, 20], [222, 80]])} elbowR={-12} look={[-12, 12]} blink={blinkAt(F, 2)} />
        <Carrier n={6} x={560} y={onStairs(560)} s={0.9} mood="worried" sway={Math.sin(F * 0.12)} blink={blinkAt(F, 1)} look={[10, -14]} />
      </Cam>
    );
  } },
  // 3 · close-up: you could ask… (mouth opens) …but you don't
  { from: 262, to: 362, z0: 1.02, z1: 1.09, render: (f) => {
    const F = f + 262, ask = F >= 272 && F < 312, dont = F >= 328;
    return (
      <Cam cx={560} cy={onStairs(560) - 270} z={2.3}>
        <Stairwell f={F} plate={1} blur />
        <Carrier n={6} x={560} y={onStairs(560)} s={0.9} mood={dont ? "sad" : ask ? "surprised" : "worried"} sweat={dont ? ramp(F, 330, 345) : 0.3} look={dont ? [-6, 12] : [14, -14]} headTilt={dont ? -6 : 0} blink={blinkAt(F, 1)} sway={Math.sin(F * 0.12)} />
      </Cam>
    );
  } },
  // 4 · two trips: three boxes already on the landing, you climb again with the other three
  { from: 362, to: 498, z0: 1.0, z1: 1.06, render: (f) => {
    const F = f + 362, x = lerp(260, 640, eio(ramp(F, 362, 495)));
    return (
      <Cam cx={540} cy={960} z={1}>
        <Stairwell f={F} plate={1} doorOpen={0.5} />
        <Stack x={930} y={SY1} n={3} s={0.9} />
        {F > 448 && <g opacity={0.28 * ramp(F, 448, 462)}><Carrier n={3} x={x - 260} y={onStairs(x - 260)} s={0.9} mood="worried" walk={F * 0.24 + 1.4} /></g>}
        <Carrier n={3} x={x} y={onStairs(x)} s={0.9} mood="worried" sweat={0.7} walk={F * 0.24} blink={blinkAt(F, 1)} look={[8, -8]} sway={Math.sin(F * 0.15) * 0.8} />
        <Dust f={F} n={40} />
      </Cam>
    );
  } },
  // 5 · why do we do this? you at the top, out of breath, all six boxes down
  { from: 498, to: 548, z0: 1.03, z1: 1.09, render: (f) => {
    const F = f + 498;
    return (
      <Cam cx={880} cy={560} z={1.9}>
        <Stairwell f={F} plate={1} doorOpen={0.5} />
        <Stack x={1010} y={SY1} n={6} s={0.9} />
        <You x={880} y={SY1} s={0.95} mood="sad" sweat={1} headTilt={-8 + Math.sin(F * 0.3) * 2} armL={-20} armR={20} bob={Math.abs(Math.sin(F * 0.25)) * 5} blink={blinkAt(F, 1)} look={[-10, 6]} />
      </Cam>
    );
  } },
  // 6 · three little stories: three empty thought clouds pop over your head
  { from: 548, to: 648, z0: 1.0, z1: 1.07, render: (f) => {
    const F = f + 548, hx = 820, hy = SY1 - 345;
    return (
      <Cam cx={700} cy={600} z={1.2}>
        <Stairwell f={F} plate={1} doorOpen={0.5} blur />
        <You x={hx} y={SY1} s={0.95} mood="worried" look={[0, -14]} blink={blinkAt(F, 1)} />
        <Bubble id="s1" x={hx - 320} y={hy - 60} w={180} h={130} tx={hx - 40} ty={hy - 10} k={pop(F, 589, 12)} />
        <Bubble id="s2" x={hx - 130} y={hy - 200} w={180} h={130} tx={hx} ty={hy - 40} k={pop(F, 600, 12)} />
        <Bubble id="s3" x={hx + 100} y={hy - 110} w={180} h={130} tx={hx + 30} ty={hy - 30} k={pop(F, 611, 12)} />
      </Cam>
    );
  } },
  // 7 · story one: "I'll be a bother." your neighbour at her door, arms crossed
  { from: 648, to: 735, z0: 1.0, z1: 1.05, render: (f) => {
    const F = f + 648;
    return (
      <g>
        <Stairwell f={F} plate={1} blur />
        <YouBelow F={F} mood="worried" />
        <StoryBubble id="b1" k={pop(F, 652, 14)}>
          <rect x={700} y={BG_ - 300} width={170} height={300} fill={DOORLIGHT} stroke={INK} strokeWidth={5} />
          <Neighbor x={660} y={BG_} s={1.15} facing={-1} mood={F > 701 ? "sly" : "neutral"} armL={40} elbowL={100} armR={40} elbowR={100} look={[-12, 0]} blink={blinkAt(F, 3)} />
          <Carrier n={2} x={300} y={BG_} s={0.95} mood="worried" look={[12, -8]} />
        </StoryBubble>
      </g>
    );
  } },
  // 8 · …sighing… and looking at the clock (her watch)
  { from: 735, to: 850, z0: 1.02, z1: 1.08, render: (f) => {
    const F = f + 735, watch = ramp(F, 792, 806);
    return (
      <g>
        <Stairwell f={F} plate={1} blur />
        <YouBelow F={F} mood="sad" />
        <StoryBubble id="b1b" k={1}>
          <rect x={700} y={BG_ - 300} width={170} height={300} fill={DOORLIGHT} stroke={INK} strokeWidth={5} />
          <Neighbor x={620} y={BG_} s={1.4} facing={-1} mood="sly" headTilt={F > 760 && F < 790 ? 8 : 0} armL={lerp(-10, 120, watch)} elbowL={lerp(0, 70, watch)} armR={10} look={watch > 0.5 ? [-14, 14] : [-12, 0]} blink={blinkAt(F, 3)} />
          {watch > 0.5 && <g transform={`translate(${620 - 76} ${BG_ - 460})`}><Watch /></g>}
          <Puff x={560} y={BG_ - 470} t={ramp(F, 765, 800)} />
          <Carrier n={2} x={260} y={BG_} s={1.0} mood="sad" look={[14, -10]} />
        </StoryBubble>
      </g>
    );
  } },
  // 9 · story two: "They'll think I'm weak." onlookers point, you shrink
  { from: 850, to: 940, z0: 1.0, z1: 1.05, render: (f) => {
    const F = f + 850, shrink = lerp(1.1, 0.65, eio(ramp(F, 905, 930)));
    return (
      <g>
        <Stairwell f={F} plate={1} blur />
        <YouBelow F={F} mood="worried" />
        <StoryBubble id="b2" k={pop(F, 854, 14)}>
          <You x={540} y={BG_} s={shrink} mood="sad" look={[0, 10]} blink={blinkAt(F, 1)} />
          <Figure x={230} y={BG_} s={1.0} coat={MUTED[0]} hair="none" mood="sly" armR={95} look={[14, 0]} blink={blinkAt(F, 4)} />
          <Figure x={850} y={BG_} s={1.0} facing={-1} coat={MUTED[1]} hair="bun" hairColor="#3c3440" mood="sly" armR={95} look={[-14, 0]} blink={blinkAt(F, 5)} />
        </StoryBubble>
      </g>
    );
  } },
  // 10 · "like asking means you can't handle things": you strain at one box; they shake their heads
  { from: 940, to: 1068, z0: 1.0, z1: 1.06, render: (f) => {
    const F = f + 940, strain = F > 985 ? Math.sin(F * 0.9) * 3 : 0;
    return (
      <g>
        <Stairwell f={F} plate={1} blur />
        <YouBelow F={F} mood="worried" sweat={0.5} />
        <StoryBubble id="b2b" k={1}>
          <Box x={600 + strain} y={BG_} w={140} h={84} />
          <You x={470} y={BG_} s={0.85} mood="worried" sweat={ramp(F, 990, 1005)} armR={70} elbowR={-10} armL={60} bob={-6 + strain} look={[10, 10]} blink={blinkAt(F, 1)} />
          <Figure x={200} y={BG_} s={1.0} coat={MUTED[0]} hair="none" mood="sly" headTilt={Math.sin(F * 0.3) * 8} look={[14, 0]} blink={blinkAt(F, 4)} />
          <Figure x={880} y={BG_} s={1.0} facing={-1} coat={MUTED[1]} hair="bun" hairColor="#3c3440" mood="sly" headTilt={Math.sin(F * 0.3 + 1) * 8} look={[-14, 0]} blink={blinkAt(F, 5)} />
        </StoryBubble>
      </g>
    );
  } },
  // 11 · story three: "They'll say no." she shakes her head and closes the door
  { from: 1068, to: 1148, z0: 1.0, z1: 1.05, render: (f) => {
    const F = f + 1068, shut = ramp(F, 1124, 1142), shake = F > 1110 && F < 1135 ? Math.sin((F - 1110) * 0.7) * 10 : 0;
    return (
      <g>
        <Stairwell f={F} plate={1} blur />
        <YouBelow F={F} mood={F > 1130 ? "sad" : "worried"} />
        <StoryBubble id="b3" k={pop(F, 1071, 14)}>
          <rect x={640} y={BG_ - 340} width={190} height={340} fill={mix(DOORLIGHT, "#0b0f1a", shut)} stroke={INK} strokeWidth={6} />
          <rect x={640} y={BG_ - 340} width={190 * shut} height={340} fill="#3b2f2a" stroke={INK} strokeWidth={5} />
          {shut < 0.85 && <Neighbor x={720} y={BG_} s={1.2} facing={-1} mood="sly" headTilt={shake} look={[-10, 0]} blink={blinkAt(F, 3)} />}
          <Carrier n={2} x={280} y={BG_} s={1.0} mood={F > 1130 ? "sad" : "worried"} look={[14, -8]} />
        </StoryBubble>
      </g>
    );
  } },
  // 12 · "and that would feel so awkward": back outside, you cringe
  { from: 1148, to: 1230, z0: 1.02, z1: 1.1, render: (f) => {
    const F = f + 1148;
    return (
      <Cam cx={560} cy={onStairs(560) - 270} z={2.3}>
        <Stairwell f={F} plate={1} blur />
        <Carrier n={6} x={560} y={onStairs(560)} s={0.9} mood="worried" sweat={1} headTilt={-8} look={[-14, 6]} blink={blinkAt(F, 1)} sway={Math.sin(F * 0.14) * 1.4} />
      </Cam>
    );
  } },
  // 13 · scientists tested these stories: the three clouds in glass jars on a lab bench
  { from: 1230, to: 1318, z0: 1.0, z1: 1.07, render: (f) => {
    const F = f + 1230;
    const jar = (x: number, i: number) => (
      <Jar key={i} x={x} y={BENCH}><g transform={`translate(0 ${-115 + Math.sin(F * 0.08 + i) * 8})`}><Bubble id={`j${i}`} x={0} y={0} w={130} h={96} tx={0} ty={55} k={pop(F, 1236 + i * 6, 12)} /></g></Jar>
    );
    return (
      <Cam cx={540} cy={960} z={1}>
        <Lab f={F} />
        {jar(230, 0)}{jar(540, 1)}{jar(850, 2)}
        <Figure x={820} y={G} s={1.05} facing={-1} coat="#5a6a8a" labCoat glasses hair="none" mood="neutral" armR={60} elbowR={-50} holdR={<Clipboard />} look={[-14, -8]} blink={blinkAt(F, 6)} headTilt={F > 1266 ? 6 : 0} />
      </Cam>
    );
  } },
  // 14 · in one study, people asked strangers for small favors (street; a passer-by walks up)
  { from: 1318, to: 1450, z0: 1.0, z1: 1.06, render: (f) => {
    const F = f + 1318, px = lerp(1250, 720, eio(ramp(F, 1330, 1415)));
    return (
      <Cam cx={540} cy={960} z={1}>
        <Street f={F} />
        <You x={300} y={G} s={1.05} mood={F > 1410 ? "happy" : "worried"} armR={F > 1375 ? 85 : 55} elbowR={-40} holdR={<Clipboard />} look={[14, -2]} blink={blinkAt(F, 1)} />
        <Figure x={px} y={G} s={1.05} facing={-1} coat={MUTED[2]} hair="tuft" mood="neutral" walk={px > 725 ? F * 0.25 : 0} look={[-12, 0]} blink={blinkAt(F, 7)} />
      </Cam>
    );
  } },
  // 15 · they guessed they'd need about twice as many people… a long imagined queue down the street; half of it fades
  { from: 1450, to: 1588, z0: 1.0, z1: 1.05, render: (f) => {
    const F = f + 1450;
    return (
      <Cam cx={540} cy={960} z={1}>
        <Street f={F} />
        {Array.from({ length: 10 }).map((_, j) => {
          const i = 9 - j; // back to front
          const x = 420 + i * 62, y = G - i * 62, s = 0.92 - i * 0.05;
          const appear = pop(F, 1457 + i * 4.5, 10), gone = i >= 5 ? ramp(F, 1551 + (i - 5) * 3, 1566 + (i - 5) * 3) : 0;
          const op = (i < 5 ? lerp(0.35, 1, ramp(F, 1548, 1566)) : 0.35) * (1 - gone);
          return (
            <g key={i} opacity={op} transform={`translate(${x} ${y}) scale(${appear}) translate(${-x} ${-y})`}>
              <Figure x={x} y={y} s={s} facing={-1} coat={MUTED[i]} hair={i % 3 === 0 ? "bun" : i % 3 === 1 ? "tuft" : "none"} hairColor="#3c3440" look={[-10, 0]} blink={blinkAt(F, 10 + i)} />
            </g>
          );
        })}
        <You x={190} y={G} s={1.0} mood="worried" armR={55} elbowR={-40} holdR={<Clipboard />} look={[14, -8]} blink={blinkAt(F, 1)} />
      </Cam>
    );
  } },
  // 16 · way more strangers said yes than they thought: the real five wave; you light up
  { from: 1588, to: 1688, z0: 1.02, z1: 1.08, render: (f) => {
    const F = f + 1588;
    return (
      <Cam cx={500} cy={1150} z={1.25}>
        <Street f={F} />
        {Array.from({ length: 5 }).map((_, j) => {
          const i = 4 - j, x = 420 + i * 62, y = G - i * 62, s = 0.92 - i * 0.05;
          const yes = ramp(F, 1612 + i * 5, 1624 + i * 5);
          return <Figure key={i} x={x} y={y} s={s} facing={-1} coat={MUTED[i]} hair={i % 3 === 0 ? "bun" : i % 3 === 1 ? "tuft" : "none"} hairColor="#3c3440" mood={yes > 0.5 ? "happy" : "neutral"} armL={lerp(-10, 150, yes)} elbowL={lerp(0, -20, yes)} headTilt={yes > 0.5 ? Math.sin((F - i * 4) * 0.4) * 5 : 0} look={[-10, 0]} blink={blinkAt(F, 10 + i)} />;
        })}
        <You x={190} y={G} s={1.0} mood={F > 1630 ? "happy" : "surprised"} armR={55} elbowR={-40} holdR={<Clipboard />} look={[14, -8]} blink={blinkAt(F, 1)} />
      </Cam>
    );
  } },
  // 17 · in other studies, the people who helped… a stranger takes your photo in the park; flash on "helped"
  { from: 1688, to: 1776, z0: 1.0, z1: 1.06, render: (f) => {
    const F = f + 1688, flash = F >= 1741 && F < 1745 ? 1 : 0, photo = eout(ramp(F, 1748, 1768));
    return (
      <Cam cx={540} cy={1000} z={1.05}>
        <Park f={F} />
        <You x={290} y={G} s={1.1} mood="happy" armL={150} elbowL={-30} look={[14, -4]} blink={blinkAt(F, 1)} />
        <Helper x={800} y={G} s={1.1} facing={-1} mood={F > 1752 ? "happy" : "neutral"} armR={85} elbowR={-55} holdR={<InstantCam flash={flash} />} look={[-12, -2]} blink={blinkAt(F, 8)} />
        {photo > 0 && <g transform={`translate(${680} ${G - 340 + photo * 70})`}><rect x={-34} y={-10} width={68} height={78} fill="#f4efe4" stroke={INK} strokeWidth={4} /><rect x={-26} y={-2} width={52} height={50} fill={mix("#2b3346", "#e3a83b", photo)} /></g>}
        {flash > 0 && <rect x={-200} y={-200} width={VW + 400} height={VH + 400} fill="#fffbe6" opacity={0.55} />}
      </Cam>
    );
  } },
  // 18 · …felt happier, and less bothered, than the askers expected: your imagined grumpy helper pops; the real one beams
  { from: 1776, to: 1876, z0: 1.02, z1: 1.08, render: (f) => {
    const F = f + 1776, burst = ramp(F, 1796, 1806);
    return (
      <Cam cx={540} cy={960} z={1.05}>
        <Park f={F} blur />
        <You x={300} y={G} s={1.1} mood={F > 1830 ? "surprised" : "neutral"} look={[14, -10]} blink={blinkAt(F, 1)} />
        <Helper x={790} y={G} s={1.1} facing={-1} mood="happy" armR={85} elbowR={-55} holdR={<InstantCam />} headTilt={Math.sin(F * 0.2) * 3} look={[-12, -2]} blink={blinkAt(F, 8)} />
        {burst < 1 && (
          <g opacity={1 - burst}>
            <Bubble id="grump" x={380} y={640} w={520} h={380} tx={300} ty={1060} k={1 + burst * 0.3}>
              <Helper x={380} y={820} s={0.6} facing={-1} mood="sly" armL={40} elbowL={100} armR={40} elbowR={100} />
            </Bubble>
          </g>
        )}
        {burst > 0 && burst < 1 && Array.from({ length: 10 }).map((_, i) => { const a = i * 0.63; return <circle key={i} cx={380 + Math.cos(a) * 280 * burst} cy={640 + Math.sin(a) * 210 * burst} r={14 * (1 - burst)} fill={BUBBLE} stroke={INK} strokeWidth={4} />; })}
      </Cam>
    );
  } },
  // 19 · and the "weak" story? the old cloud: you, small, with pointing onlookers
  { from: 1876, to: 1936, z0: 1.0, z1: 1.05, render: (f) => {
    const F = f + 1876;
    return (
      <g>
        <Office f={F} lamp={0.4} blur />
        <StoryBubble id="weak2" k={pop(F, 1886, 12)}>
          <You x={540} y={BG_} s={0.65} mood="sad" look={[0, 10]} blink={blinkAt(F, 1)} />
          <Figure x={230} y={BG_} s={1.0} coat={MUTED[0]} hair="none" mood="sly" armR={95} look={[14, 0]} />
          <Figure x={850} y={BG_} s={1.0} facing={-1} coat={MUTED[1]} hair="bun" hairColor="#3c3440" mood="sly" armR={95} look={[-14, 0]} />
        </StoryBubble>
      </g>
    );
  } },
  // 20 · asked for advice on something hard: a tangled knot on the desk under the lamp; you scratch your head
  { from: 1936, to: 2018, z0: 1.0, z1: 1.07, render: (f) => {
    const F = f + 1936;
    return (
      <Cam cx={540} cy={1050} z={1.1}>
        <Office f={F} />
        <Knot x={560} y={DESK_Y} f={F} s={1.0} />
        <You x={290} y={G} s={1.1} mood="worried" armR={150} elbowR={-110} headTilt={6} look={[14, 10]} blink={blinkAt(F, 1)} />
        <Coworker x={840} y={G} s={1.1} facing={-1} mood="neutral" look={[-10, 6]} blink={blinkAt(F, 9)} />
      </Cam>
    );
  } },
  // 21 · the person they asked thought they were smarter, not weaker: in the coworker's cloud you stand tall, a bulb lights
  { from: 2018, to: 2148, z0: 1.0, z1: 1.06, render: (f) => {
    const F = f + 2018, on = ramp(F, 2070, 2080), grow = lerp(0.6, 1.0, eout(ramp(F, 2098, 2112)));
    return (
      <Cam cx={540} cy={960} z={1.05}>
        <Office f={F} blur />
        <Knot x={560} y={DESK_Y} f={F} s={1.0} />
        <You x={290} y={G} s={1.1} mood={F < 2060 ? "surprised" : "happy"} armR={70} elbowR={-30} look={[16, -4]} blink={blinkAt(F, 1)} />
        <Coworker x={840} y={G} s={1.1} facing={-1} mood="happy" headTilt={F > 2066 ? Math.sin((F - 2066) * 0.35) * 5 : 0} look={[-12, -4]} blink={blinkAt(F, 9)} />
        <Bubble id="smart" x={620} y={600} w={700} h={560} tx={820} ty={1020} k={pop(F, 2040, 14)}>
          <You x={620} y={800} s={0.75 * grow} mood="happy" armL={F > 2075 ? 150 : -10} />
          <Bulb x={620} y={800 - 400 * 0.75 * grow - 70} on={on} s={0.8} />
        </Bubble>
      </Cam>
    );
  } },
  // 22 · so you expected a sigh, a no, and a weird look: three clouds over you on the stairs
  { from: 2148, to: 2308, z0: 1.0, z1: 1.06, render: (f) => {
    const F = f + 2148;
    const mini = (tilt: number, puff: number) => <g><Neighbor x={0} y={70} s={0.4} facing={-1} mood="sly" headTilt={tilt} /><Puff x={-24} y={-100} t={puff} /></g>;
    const bub = (i: number, at: number, kid: React.ReactNode) => (
      <Bubble id={`e${i}`} x={230 + i * 310} y={560 - (i % 2) * 120} w={280} h={220} tx={240} ty={onStairs(240) - 400} k={pop(F, at, 12)}>
        <g transform={`translate(${230 + i * 310} ${560 - (i % 2) * 120})`}>{kid}</g>
      </Bubble>
    );
    return (
      <Cam cx={540} cy={960} z={1}>
        <Stairwell f={F} plate={1} />
        <Neighbor x={DOOR_X - 20} y={SY1} s={0.85} facing={-1} armR={78} elbowR={-10} look={[-8, 10]} blink={blinkAt(F, 2)} />
        <Carrier n={6} x={240} y={onStairs(240)} s={0.9} mood="worried" look={[10, -14]} blink={blinkAt(F, 1)} sway={Math.sin(F * 0.12)} />
        {bub(0, 2191, mini(0, ramp(F, 2195, 2225)))}
        {bub(1, 2227, mini(F > 2230 ? Math.sin(F * 0.7) * 9 : 0, 0))}
        {bub(2, 2261, mini(14, 0))}
      </Cam>
    );
  } },
  // 23 · what you usually get: a yes, a smile… she comes down the stairs; your clouds pop
  { from: 2308, to: 2400, z0: 1.0, z1: 1.05, render: (f) => {
    const F = f + 2308, nx = lerp(DOOR_X - 20, 520, eio(ramp(F, 2312, 2380)));
    const gone = (at: number) => 1 - ramp(F, at, at + 8);
    return (
      <Cam cx={540} cy={960} z={1}>
        <Stairwell f={F} plate={1} />
        <Neighbor x={nx} y={onStairs(nx)} s={0.9} facing={-1} walk={nx > 530 ? F * 0.24 : 0} mood={F > 2350 ? "happy" : "neutral"} headTilt={F > 2352 && F < 2375 ? Math.sin((F - 2352) * 0.5) * 7 : 0} look={[-12, 10]} blink={blinkAt(F, 2)} />
        <Carrier n={6} x={240} y={onStairs(240)} s={0.9} mood={F > 2390 ? "happy" : "surprised"} look={[12, -12]} blink={blinkAt(F, 1)} sway={Math.sin(F * 0.12)} />
        {[0, 1, 2].map((i) => gone(2340 + i * 14) > 0 && <g key={i} opacity={gone(2340 + i * 14)}><Bubble id={`g${i}`} x={230 + i * 310} y={560 - (i % 2) * 120} w={280} h={220} tx={240} ty={onStairs(240) - 400} k={1 + (1 - gone(2340 + i * 14)) * 0.3} /></g>)}
      </Cam>
    );
  } },
  // 24 · …and more respect: she takes half the stack
  { from: 2400, to: 2482, z0: 1.02, z1: 1.08, render: (f) => {
    const F = f + 2400, take = eio(ramp(F, 2420, 2450));
    return (
      <Cam cx={400} cy={onStairs(400) - 260} z={1.8}>
        <Stairwell f={F} plate={1} blur />
        <Carrier who={Neighbor} n={take > 0.5 ? 3 : 0} x={520} y={onStairs(520)} s={0.9} facing={-1} mood="happy" look={[-12, 4]} blink={blinkAt(F, 2)} />
        <Carrier n={take > 0.5 ? 3 : 6} x={240} y={onStairs(240)} s={0.9} mood="happy" look={[12, -6]} blink={blinkAt(F, 1)} />
        {take > 0 && take < 1 && <Stack x={lerp(323, 437, take)} y={onStairs(240) - 135 - 167 - Math.sin(take * Math.PI) * 60} n={3} s={0.9} />}
      </Cam>
    );
  } },
  // 25 · next time your hands are full… try five easy words: close-up, you take a breath
  { from: 2482, to: 2595, z0: 1.02, z1: 1.09, render: (f) => {
    const F = f + 2482;
    return (
      <Cam cx={560} cy={onStairs(560) - 270} z={2.3}>
        <Stairwell f={F} plate={1} blur />
        <Carrier n={6} x={560} y={onStairs(560)} s={0.9} mood={F > 2525 ? "neutral" : "worried"} look={F > 2530 ? [14, -14] : [0, 6]} bob={Math.sin(F * 0.08) * 4} blink={blinkAt(F, 1)} sway={Math.sin(F * 0.12)} />
      </Cam>
    );
  } },
  // 26 · "Can you help me out?" you ask up the stairs; she smiles and comes to help
  { from: 2595, to: 2650, z0: 1.0, z1: 1.05, render: (f) => {
    const F = f + 2595, talk = F >= 2599 && F < 2626 && Math.floor(F / 4) % 2 === 0;
    return (
      <Cam cx={740} cy={760} z={1.35}>
        <Stairwell f={F} plate={1} />
        <Neighbor x={DOOR_X - 40} y={SY1} s={0.9} facing={-1} mood={F > 2620 ? "happy" : "neutral"} armL={F > 2622 ? 120 : -10} elbowL={-20} look={[-14, 12]} blink={blinkAt(F, 2)} />
        <Carrier n={6} x={540} y={onStairs(540)} s={0.9} mood={talk ? "surprised" : "happy"} look={[16, -16]} blink={blinkAt(F, 1)} sway={Math.sin(F * 0.12)} />
      </Cam>
    );
  } },
  // 27 · so… both of you climb, three boxes each, warm light
  { from: 2650, to: 2715, z0: 1.0, z1: 1.04, render: (f) => {
    const F = f + 2650, x = lerp(300, 480, eio(ramp(F, 2650, 2715)));
    return (
      <Cam cx={540} cy={960} z={1}>
        <Stairwell f={F} plate={1} />
        <Carrier who={Neighbor} n={3} x={x + 230} y={onStairs(x + 230)} s={0.9} mood="happy" walk={F * 0.22 + 1} look={[10, -4]} blink={blinkAt(F, 2)} />
        <Carrier n={3} x={x} y={onStairs(x)} s={0.9} mood="happy" walk={F * 0.22} look={[12, -6]} blink={blinkAt(F, 1)} />
        <Dust f={F} n={40} />
      </Cam>
    );
  } },
  // 28 · …what are you still carrying alone? close on you at the top, one last box, looking at us
  { from: 2715, to: FILM_FRAMES, z0: 1.0, z1: 1.06, render: (f) => {
    const F = f + 2715;
    return (
      <Cam cx={900} cy={SY1 - 250} z={2.2}>
        <Stairwell f={F} plate={1} blur />
        <Carrier n={1} x={900} y={SY1} s={0.9} mood="neutral" look={F > 2722 ? [0, 4] : [-10, -2]} headTilt={F > 2722 ? -4 : 0} blink={blinkAt(F, 1)} />
      </Cam>
    );
  } },
];

export const HelpFilm: React.FC = () => {
  const f = useCurrentFrame();
  const fade = Math.max(1 - ramp(f, 0, 10), ramp(f, FILM_FRAMES - 18, FILM_FRAMES - 1));
  return (
    <AbsoluteFill style={{ backgroundColor: NIGHT }}>
      <Soundtrack total={FILM_FRAMES} voice={staticFile("projects/asking-for-help/narration.wav")} voiceEnd={VOICE_END} amb="amb_room_tone" ambVol={0.6} />
      <svg width={0} height={0} style={{ position: "absolute" }}>
        <defs>
          <filter id="dof"><feGaussianBlur stdDeviation="7" /></filter>
          <linearGradient id="wallGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#151c2e" /><stop offset="1" stopColor={WALL} /></linearGradient>
          <linearGradient id="duskGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1c2240" /><stop offset="0.7" stopColor="#3a3150" /><stop offset="1" stopColor="#5a4050" /></linearGradient>
          <linearGradient id="parkGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0f1626" /><stop offset="1" stopColor="#1b2a3a" /></linearGradient>
          <linearGradient id="warmCone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={WARM} stopOpacity="0.55" /><stop offset="1" stopColor={WARM} stopOpacity="0.04" /></linearGradient>
          <radialGradient id="warmPool"><stop offset="0" stopColor={WARM} stopOpacity="0.5" /><stop offset="1" stopColor={WARM} stopOpacity="0" /></radialGradient>
          <linearGradient id="coolCone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#cfe6ff" stopOpacity="0.4" /><stop offset="1" stopColor="#cfe6ff" stopOpacity="0.03" /></linearGradient>
          <radialGradient id="coolPool"><stop offset="0" stopColor="#cfe6ff" stopOpacity="0.35" /><stop offset="1" stopColor="#cfe6ff" stopOpacity="0" /></radialGradient>
          <radialGradient id="bulbGlow"><stop offset="0" stopColor="#ffe7a3" stopOpacity="0.8" /><stop offset="1" stopColor="#ffe7a3" stopOpacity="0" /></radialGradient>
          <radialGradient id="vig" cx="0.5" cy="0.5" r="0.75"><stop offset="0.55" stopColor="#05070d" stopOpacity="0" /><stop offset="1" stopColor="#05070d" stopOpacity="0.6" /></radialGradient>
        </defs>
      </svg>
      <Shots f={f} shots={SHOTS} />
      <svg width={VW} height={VH} style={{ position: "absolute", inset: 0 }}><rect width={VW} height={VH} fill="url(#vig)" /></svg>
      <Captions f={f} words={WORDS} chunks={CHUNKS} />
      <AbsoluteFill style={{ backgroundColor: "#000", opacity: fade }} />
    </AbsoluteFill>
  );
};
