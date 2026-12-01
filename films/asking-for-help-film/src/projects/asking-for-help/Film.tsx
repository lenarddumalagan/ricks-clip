import React from "react";
import { AbsoluteFill, staticFile, useCurrentFrame } from "remotion";
import { blinkAt, Captions, clamp01, eio, eout, Figure, FigureProps, INK, keys, lerp, mix, pop, ramp, rnd, ShotDef, Shots, Soundtrack, VH, VW } from "./kit";
import { CHUNKS, VOICE_END, WORDS } from "./words";

// "Why Some People Hate Asking for Help" (16:9, ~94 s, human behaviour explainer). 2560x1440 world, rendered at 1920x1080.
// Narration: the user's own recording (90.9 s), aligned word by word to the script with pocketsphinx (tools/align.py), muxed at +15 frames.
// Every idea is acted out; the only text besides plain subtitles is the floor plate "4" on the stairwell wall.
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

// ---------- camera: frame a world point at a zoom (Shots adds the slow push on top) ----------
const Cam: React.FC<{ cx: number; cy: number; z: number; children: React.ReactNode }> = ({ cx, cy, z, children }) => (
  <g transform={`translate(${VW / 2} ${VH / 2}) scale(${z}) translate(${-cx} ${-cy})`}>{children}</g>
);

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
// a soft light cone + pool, screen-blended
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
// a stack of n boxes standing on (x, y); sway = small wobble
const Stack: React.FC<{ x: number; y: number; n: number; sway?: number }> = ({ x, y, n, sway = 0 }) => (
  <g>
    {Array.from({ length: n }).map((_, i) => (
      <Box key={i} x={x + (rnd(`bx${i}`) - 0.5) * 14 + sway * i * 2.2} y={y - i * 62} rot={(rnd(`br${i}`) - 0.5) * 5 + sway * i * 0.6} />
    ))}
  </g>
);

// characters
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
      {n > 0 && <Stack x={p.x + fc * 92 * s} y={p.y - 150 * s} n={n} sway={sway} />}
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
      <defs>
        <clipPath id={`clip-${id}`}><ellipse cx={x} cy={y} rx={w * 0.47} ry={h * 0.42} /></clipPath>
      </defs>
      {pts.map(([cx, cy, r], i) => <circle key={i} cx={cx} cy={cy} r={r} fill={BUBBLE} stroke={INK} strokeWidth={6} />)}
      <ellipse cx={x} cy={y} rx={w * 0.5} ry={h * 0.44} fill={BUBBLE} />
      <ellipse cx={x} cy={y} rx={w * 0.47} ry={h * 0.42} fill={BUBBLE_IN} />
      <g clipPath={`url(#clip-${id})`}>{children}</g>
    </g>
  );
};
// a little sigh puff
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
    <rect x={-95} y={-250} width={190} height={250} rx={26} fill="#a8d4ff" opacity={0.14} stroke="#cfe6ff" strokeWidth={5} />
    <rect x={-80} y={-276} width={160} height={30} rx={8} fill="#5b6378" stroke={INK} strokeWidth={5} />
    <path d="M -70,-220 q -8,80 0,170" stroke="#e9f4ff" strokeWidth={8} opacity={0.35} fill="none" strokeLinecap="round" />
  </g>
);

// ---------- set 1: the stairwell (four floors up; the neighbor's door at the top) ----------
const SX0 = 260, SY0 = 1330, SX1 = 1980, SY1 = 610, NSTEP = 14;
const SW = (SX1 - SX0) / NSTEP, SH = (SY0 - SY1) / NSTEP;
const stairY = (x: number) => (x <= SX0 ? SY0 : x >= SX1 ? SY1 : SY0 - ((x - SX0) / SW) * SH);
const DOOR_X = 2290, DOOR_W = 230, DOOR_H = 390;
const Stairwell: React.FC<{ f: number; doorOpen?: number; plate?: number; blur?: boolean }> = ({ f, doorOpen = 1, plate = 0, blur }) => {
  let steps = `M 0,${VH} L 0,${SY0} L ${SX0},${SY0}`;
  for (let i = 0; i < NSTEP; i++) steps += ` L ${SX0 + i * SW},${SY0 - (i + 1) * SH} L ${SX0 + (i + 1) * SW},${SY0 - (i + 1) * SH}`;
  steps += ` L ${VW},${SY1} L ${VW},${VH} Z`;
  const flick = 0.92 + 0.08 * Math.sin(f * 0.21) * Math.sin(f * 0.077);
  return (
    <g filter={blur ? "url(#dof)" : undefined}>
      <rect width={VW} height={VH} fill="url(#wallGrad)" />
      {Array.from({ length: 22 }).map((_, i) => <rect key={i} x={i * 120} y={0} width={4} height={VH} fill={WALL_LINE} />)}
      {/* wall lamp mid-flight: the one warm light */}
      <rect x={1088} y={330} width={64} height={22} rx={6} fill="#2c3550" stroke={INK} strokeWidth={5} />
      <path d="M 1080,352 L 1160,352 L 1140,392 L 1100,392 Z" fill="#ffe4b0" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
      <Cone x={1120} y={392} w1={70} w2={900} h={760} op={0.55 * flick} />
      {/* top landing: the neighbour's door, light spilling out */}
      <rect x={DOOR_X - DOOR_W / 2 - 18} y={SY1 - DOOR_H - 18} width={DOOR_W + 36} height={DOOR_H + 18} fill="#151b2c" stroke={INK} strokeWidth={6} />
      <rect x={DOOR_X - DOOR_W / 2} y={SY1 - DOOR_H} width={DOOR_W} height={DOOR_H} fill={mix("#0b0f1a", DOORLIGHT, doorOpen)} />
      <path d={`M ${DOOR_X - DOOR_W / 2},${SY1 - DOOR_H} L ${DOOR_X - DOOR_W / 2 - DOOR_W * 0.55 * doorOpen},${SY1 - DOOR_H + 30} L ${DOOR_X - DOOR_W / 2 - DOOR_W * 0.55 * doorOpen},${SY1 + 4} L ${DOOR_X - DOOR_W / 2},${SY1} Z`} fill="#3b2f2a" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
      <g style={{ mixBlendMode: "screen" }} opacity={0.5 * doorOpen}>
        <path d={`M ${DOOR_X - DOOR_W / 2},${SY1} L ${DOOR_X + DOOR_W / 2},${SY1} L ${DOOR_X + 40},${SY1 + 160} L ${DOOR_X - 520},${SY1 + 160} Z`} fill="url(#warmPool)" />
      </g>
      {/* floor plate: the only in-scene text */}
      <g transform={`translate(2060 ${SY1 - 250}) scale(${pop(plate, 0) * 1})`} opacity={clamp01(plate)}>
        <rect x={-34} y={-40} width={68} height={80} rx={8} fill="#d9d2c2" stroke={INK} strokeWidth={5} />
        <text x={0} y={22} textAnchor="middle" fontFamily="Inter" fontWeight={800} fontSize={58} fill={INK}>4</text>
      </g>
      {/* the staircase */}
      <path d={steps} fill={STEP} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      {Array.from({ length: NSTEP }).map((_, i) => <rect key={i} x={SX0 + i * SW} y={SY0 - (i + 1) * SH} width={SW} height={7} fill={STEP_TOP} />)}
      <rect x={0} y={SY0} width={SX0} height={7} fill={STEP_TOP} />
      <rect x={SX1} y={SY1} width={VW - SX1} height={7} fill={STEP_TOP} />
      {/* banister */}
      {Array.from({ length: 8 }).map((_, i) => { const x = SX0 + 60 + i * 2 * SW; return <rect key={i} x={x} y={stairY(x) - 200} width={9} height={200} fill={RAIL} />; })}
      <path d={`M ${SX0 - 40},${SY0 - 200} L ${SX1 + 40},${SY1 - 200}`} stroke={RAIL} strokeWidth={14} strokeLinecap="round" />
    </g>
  );
};
// place someone on the stairs at x
const onStairs = (x: number) => stairY(x) - 2;

// ---------- set 2: lab bench ----------
const Lab: React.FC<{ f: number; blur?: boolean }> = ({ f, blur }) => (
  <g filter={blur ? "url(#dof)" : undefined}>
    <rect width={VW} height={VH} fill="url(#wallGrad)" />
    {Array.from({ length: 12 }).map((_, i) => <rect key={i} x={i * 230 + 40} y={160} width={150} height={220} rx={10} fill="#1f2840" stroke="#161d30" strokeWidth={6} />)}
    <rect x={1000} y={120} width={560} height={26} rx={8} fill="#2c3550" stroke={INK} strokeWidth={5} />
    <Cone x={1280} y={146} w1={300} w2={1400} h={880} op={0.5} color="cool" />
    <rect x={0} y={1030} width={VW} height={410} fill="#151b2b" />
    <rect x={520} y={980} width={1520} height={60} rx={10} fill="#3a4466" stroke={INK} strokeWidth={6} />
    <rect x={600} y={1040} width={30} height={300} fill="#262f4a" /><rect x={1930} y={1040} width={30} height={300} fill="#262f4a" />
    <Dust f={f} n={30} color="#cfe6ff" />
  </g>
);

// ---------- set 3: the street at dusk ----------
const STREET_G = 1270;
const Street: React.FC<{ f: number; blur?: boolean }> = ({ f, blur }) => (
  <g filter={blur ? "url(#dof)" : undefined}>
    <rect width={VW} height={VH} fill="url(#duskGrad)" />
    {[[0, 520, 380], [420, 380, 300], [760, 600, 420], [1220, 300, 360], [1620, 460, 340], [2000, 340, 300], [2330, 560, 260]].map(([x, top, w], i) => (
      <g key={i}>
        <rect x={x} y={top} width={w} height={STREET_G - top} fill={i % 2 ? "#1a2034" : "#161b2d"} />
        {Array.from({ length: 8 }).map((_, j) => <rect key={j} x={x + 30 + (j % 3) * (w / 3.2)} y={top + 50 + Math.floor(j / 3) * 120} width={44} height={60} fill={rnd(`w${i}${j}`) > 0.6 ? "#f6c56f" : "#232a40"} opacity={0.85} />)}
      </g>
    ))}
    <rect x={0} y={STREET_G} width={VW} height={VH - STREET_G} fill="#202638" />
    <rect x={0} y={STREET_G} width={VW} height={8} fill="#2d3550" />
    {/* streetlamp: the light */}
    <rect x={1950} y={420} width={14} height={850} fill={RAIL} />
    <path d="M 1957,420 q 0,-60 -70,-60 l -40,0" stroke={RAIL} strokeWidth={14} fill="none" />
    <path d="M 1810,360 L 1890,360 L 1875,392 L 1825,392 Z" fill="#ffe4b0" stroke={INK} strokeWidth={5} />
    <Cone x={1850} y={392} w1={60} w2={1000} h={880} op={0.6} />
    <Dust f={f} n={35} />
  </g>
);

// ---------- set 4: a park at night (bench + lamp) ----------
const Park: React.FC<{ f: number; blur?: boolean }> = ({ f, blur }) => (
  <g filter={blur ? "url(#dof)" : undefined}>
    <rect width={VW} height={VH} fill="url(#parkGrad)" />
    {[[200, 700, 260], [700, 640, 300], [1900, 680, 280], [2400, 720, 240]].map(([x, y, r], i) => (
      <g key={i}><rect x={x - 14} y={y} width={28} height={STREET_G - y} fill="#0f1420" /><circle cx={x} cy={y - r * 0.4} r={r} fill="#142235" /><circle cx={x + r * 0.5} cy={y - r * 0.1} r={r * 0.7} fill="#162839" /></g>
    ))}
    <rect x={0} y={STREET_G} width={VW} height={VH - STREET_G} fill="#162232" />
    <rect x={1200} y={430} width={14} height={840} fill={RAIL} />
    <circle cx={1207} cy={412} r={30} fill="#ffe4b0" stroke={INK} strokeWidth={5} />
    <Cone x={1207} y={440} w1={60} w2={1100} h={830} op={0.6} />
    <g transform="translate(1480 1270)"><rect x={-170} y={-90} width={340} height={22} rx={6} fill="#4a3a30" stroke={INK} strokeWidth={5} /><rect x={-170} y={-170} width={340} height={20} rx={6} fill="#4a3a30" stroke={INK} strokeWidth={5} /><rect x={-150} y={-68} width={16} height={68} fill={RAIL} /><rect x={134} y={-68} width={16} height={68} fill={RAIL} /></g>
    <Dust f={f} n={30} />
  </g>
);

// ---------- set 5: office at night (desk lamp) ----------
const DESK_Y = 960;
const Office: React.FC<{ f: number; lamp?: number; blur?: boolean }> = ({ f, lamp = 1, blur }) => (
  <g filter={blur ? "url(#dof)" : undefined}>
    <rect width={VW} height={VH} fill="url(#wallGrad)" />
    <rect x={260} y={200} width={760} height={460} fill="#0f1526" stroke="#232c45" strokeWidth={10} />
    {Array.from({ length: 14 }).map((_, i) => <rect key={i} x={300 + (i % 7) * 100} y={260 + Math.floor(i / 7) * 180} width={40} height={90} fill={rnd(`o${i}`) > 0.55 ? "#f6c56f" : "#1c2440"} opacity={0.6} />)}
    <rect x={0} y={1200} width={VW} height={240} fill="#151b2b" />
    {/* desk + lamp */}
    <rect x={700} y={DESK_Y} width={1300} height={46} rx={8} fill="#5a4636" stroke={INK} strokeWidth={6} />
    <rect x={760} y={DESK_Y + 46} width={28} height={300} fill="#3a2d24" /><rect x={1910} y={DESK_Y + 46} width={28} height={300} fill="#3a2d24" />
    <path d={`M 1640,${DESK_Y} l 60,-10 l 40,-260 l -120,-60`} stroke={INK} strokeWidth={12} fill="none" strokeLinejoin="round" />
    <path d={`M 1560,${DESK_Y - 360} l 130,40 l -40,70 l -130,-40 z`} fill="#2f6a5a" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
    <Cone x={1520} y={DESK_Y - 290} w1={80} w2={760} h={290} op={0.75 * lamp} />
    <Dust f={f} n={25} />
  </g>
);
// "something hard": a tangled knot on the desk
const Knot: React.FC<{ x: number; y: number; f: number; s?: number }> = ({ x, y, f, s = 1 }) => {
  let d = "";
  for (let i = 0; i < 40; i++) { const a = i * 1.7 + f * 0.01, r = 50 + 40 * Math.sin(i * 0.9); d += `${i ? "L" : "M"} ${Math.cos(a) * r},${-70 + Math.sin(a) * r * 0.75} `; }
  return <g transform={`translate(${x} ${y}) scale(${s})`}><path d={d} stroke="#d9584a" strokeWidth={9} fill="none" strokeLinejoin="round" /><path d={d} stroke={INK} strokeWidth={3} fill="none" opacity={0.4} /></g>;
};

// ---------- story-bubble contents (mini scenes, drawn around the bubble centre) ----------
const MiniDoor: React.FC<{ x: number; y: number; open?: number }> = ({ x, y, open = 1 }) => (
  <g><rect x={x - 70} y={y - 260} width={140} height={260} fill={mix("#0b0f1a", DOORLIGHT, open)} stroke={INK} strokeWidth={5} /></g>
);

// ---------- shots ----------
const T = (F: number, a: number) => F - a; // frames since a cue
const SHOTS: ShotDef[] = [
  // 1 · wide: you at the bottom of four flights with six boxes; the floor plate "4" lights up on "four floors"
  { from: 0, to: 145, z0: 1.0, z1: 1.06, render: (f) => {
    const F = f, x = lerp(300, 560, eio(ramp(F, 20, 140)));
    return (
      <Cam cx={1280} cy={720} z={1}>
        <Stairwell f={F} plate={ramp(F, 95, 110)} />
        <Carrier n={6} x={x} y={onStairs(x)} s={0.95} mood="worried" walk={F > 20 ? F * 0.22 : 0} sway={Math.sin(F * 0.12) * 1.2} blink={blinkAt(F, 1)} look={[8, -10]} />
        <Neighbor x={DOOR_X - 30} y={SY1} s={0.9} facing={-1} armR={78} elbowR={-10} look={[-8, 8]} blink={blinkAt(F, 2)} />
        <Dust f={F} n={45} />
      </Cam>
    );
  } },
  // 2 · medium on the top landing: your neighbour is right there, holding the door
  { from: 145, to: 262, z0: 1.0, z1: 1.07, render: (f) => {
    const F = f + 145, open = keys(F, [[145, 0.6], [214, 1]]);
    return (
      <Cam cx={2050} cy={470} z={1.9}>
        <Stairwell f={F} doorOpen={open} plate={1} />
        <Neighbor x={DOOR_X - 40} y={SY1} s={1} facing={-1} armR={keys(F, [[200, 20], [222, 80]])} elbowR={-12} mood="neutral" look={[-12, 10]} blink={blinkAt(F, 2)} />
        <Carrier n={6} x={1500} y={onStairs(1500)} s={0.95} mood="worried" sway={Math.sin(F * 0.12)} blink={blinkAt(F, 1)} look={[10, -12]} />
        <Dust f={F} n={30} x={1500} y={100} w={1100} h={700} />
      </Cam>
    );
  } },
  // 3 · close-up: you could ask… (mouth opens) …but you don't (looks down, sweat)
  { from: 262, to: 362, z0: 1.02, z1: 1.09, render: (f) => {
    const F = f + 262, ask = F >= 272 && F < 312, dont = F >= 328;
    return (
      <Cam cx={1500} cy={onStairs(1500) - 300} z={2.6}>
        <Stairwell f={F} plate={1} blur />
        <Carrier n={6} x={1500} y={onStairs(1500)} s={0.95} mood={dont ? "sad" : ask ? "surprised" : "worried"} sweat={dont ? ramp(F, 330, 345) : 0.3} look={dont ? [-6, 12] : [14, -14]} headTilt={dont ? -6 : 0} blink={blinkAt(F, 1)} sway={Math.sin(F * 0.12)} />
      </Cam>
    );
  } },
  // 4 · two trips: three boxes already up top, you climb again with the other three
  { from: 362, to: 498, z0: 1.0, z1: 1.06, render: (f) => {
    const F = f + 362, x = lerp(700, 1350, eio(ramp(F, 362, 495)));
    return (
      <Cam cx={1350} cy={720} z={1.1}>
        <Stairwell f={F} plate={1} doorOpen={0.5} />
        <Stack x={2100} y={SY1} n={3} />
        <Carrier n={3} x={x} y={onStairs(x)} s={0.95} mood="worried" sweat={0.7} walk={F * 0.24} blink={blinkAt(F, 1)} look={[8, -8]} sway={Math.sin(F * 0.15) * 0.8} />
        {F > 448 && <g opacity={0.28 * ramp(F, 448, 462)}><Carrier n={3} x={x - 420} y={onStairs(x - 420)} s={0.95} mood="worried" walk={F * 0.24 + 1.4} /></g>}
        <Dust f={F} n={40} />
      </Cam>
    );
  } },
  // 5 · why do we do this? you at the top, out of breath, boxes down
  { from: 498, to: 548, z0: 1.03, z1: 1.09, render: (f) => {
    const F = f + 498;
    return (
      <Cam cx={2020} cy={420} z={2.0}>
        <Stairwell f={F} plate={1} doorOpen={0.5} />
        <Stack x={2160} y={SY1} n={6} />
        <You x={1980} y={SY1} s={1} mood="sad" sweat={1} headTilt={-8 + Math.sin(F * 0.3) * 2} armL={-20} armR={20} bob={Math.abs(Math.sin(F * 0.25)) * 5} blink={blinkAt(F, 1)} look={[-10, 6]} />
      </Cam>
    );
  } },
  // 6 · three little stories: three empty thought clouds pop over your head
  { from: 548, to: 648, z0: 1.0, z1: 1.07, render: (f) => {
    const F = f + 548;
    const hx = 1980, hy = SY1 - 360;
    return (
      <Cam cx={1980} cy={330} z={1.8}>
        <Stairwell f={F} plate={1} doorOpen={0.5} blur />
        <You x={hx} y={SY1} s={1} mood="worried" look={[0, -14]} blink={blinkAt(F, 1)} />
        <Bubble id="s1" x={hx - 280} y={hy - 190} w={210} h={150} tx={hx - 40} ty={hy - 20} k={pop(F, 589, 12)} />
        <Bubble id="s2" x={hx} y={hy - 300} w={210} h={150} tx={hx} ty={hy - 40} k={pop(F, 600, 12)} />
        <Bubble id="s3" x={hx + 280} y={hy - 190} w={210} h={150} tx={hx + 40} ty={hy - 20} k={pop(F, 611, 12)} />
      </Cam>
    );
  } },
  // 7 · story one: "I'll be a bother." in the cloud, your neighbour at her door, arms crossed, annoyed
  { from: 648, to: 735, z0: 1.0, z1: 1.05, render: (f) => {
    const F = f + 648;
    return (
      <g>
        <Cam cx={1280} cy={720} z={1}>
          <Stairwell f={F} plate={1} blur />
          <Carrier n={6} x={900} y={onStairs(900) + 150} s={1.7} mood="worried" look={[14, -16]} blink={blinkAt(F, 1)} sway={Math.sin(F * 0.12)} />
        </Cam>
        <Bubble id="b1" x={1560} y={520} w={1250} h={760} tx={1060} ty={560} k={pop(F, 652, 14)}>
          <MiniDoor x={1700} y={850} />
          <Neighbor x={1580} y={850} s={1.2} facing={-1} mood={F > 701 ? "sly" : "neutral"} armL={40} elbowL={100} armR={40} elbowR={100} look={[-12, 0]} blink={blinkAt(F, 3)} />
          <Carrier n={2} x={1180} y={850} s={0.9} mood="worried" look={[12, -8]} />
        </Bubble>
      </g>
    );
  } },
  // 8 · …sighing… and looking at the clock (her watch)
  { from: 735, to: 850, z0: 1.02, z1: 1.08, render: (f) => {
    const F = f + 735, watch = ramp(F, 792, 806);
    return (
      <g>
        <Cam cx={1280} cy={720} z={1}><Stairwell f={F} plate={1} blur /></Cam>
        <Bubble id="b1b" x={1280} y={640} w={1800} h={1100} tx={400} ty={1300} k={1}>
          <MiniDoor x={1520} y={1100} />
          <Neighbor x={1360} y={1100} s={1.7} facing={-1} mood="sly" headTilt={F > 760 && F < 790 ? 8 : 0} armL={lerp(-10, 120, watch)} elbowL={lerp(0, 70, watch)} armR={10} look={watch > 0.5 ? [-14, 14] : [-12, 0]} blink={blinkAt(F, 3)} holdR={undefined} />
          {watch > 0.5 && <g transform={`translate(${1360 - 92} ${1100 - 560})`}><Watch /></g>}
          <Puff x={1290} y={1100 - 560} t={ramp(F, 765, 800)} />
          <Carrier n={2} x={760} y={1100} s={1.3} mood="sad" look={[14, -10]} />
        </Bubble>
      </g>
    );
  } },
  // 9 · story two: "They'll think I'm weak." onlookers point, you shrink
  { from: 850, to: 940, z0: 1.0, z1: 1.05, render: (f) => {
    const F = f + 850, shrink = lerp(1.2, 0.7, eio(ramp(F, 905, 930)));
    return (
      <g>
        <Cam cx={1280} cy={720} z={1}><Stairwell f={F} plate={1} blur /></Cam>
        <Bubble id="b2" x={1280} y={640} w={1800} h={1100} tx={1280} ty={1300} k={pop(F, 854, 14)}>
          <You x={1280} y={1080} s={shrink} mood="sad" look={[0, 10]} blink={blinkAt(F, 1)} />
          <Figure x={720} y={1080} s={1.15} coat={MUTED[0]} hair="none" mood="sly" armR={95} look={[14, 0]} blink={blinkAt(F, 4)} />
          <Figure x={1840} y={1080} s={1.15} facing={-1} coat={MUTED[1]} hair="bun" hairColor="#3c3440" mood="sly" armR={95} look={[-14, 0]} blink={blinkAt(F, 5)} />
        </Bubble>
      </g>
    );
  } },
  // 10 · "like asking means you can't handle things": you try to lift one box, it won't budge; they shake their heads
  { from: 940, to: 1068, z0: 1.0, z1: 1.06, render: (f) => {
    const F = f + 940, strain = F > 985 ? Math.sin(F * 0.9) * 3 : 0;
    return (
      <g>
        <Cam cx={1280} cy={720} z={1}><Stairwell f={F} plate={1} blur /></Cam>
        <Bubble id="b2b" x={1280} y={640} w={1800} h={1100} tx={1280} ty={1300} k={1}>
          <Box x={1360 + strain} y={1080} w={150} h={90} />
          <You x={1200} y={1080} s={0.9} mood="worried" sweat={ramp(F, 990, 1005)} armR={70} elbowR={-10} armL={60} bob={-6 + strain} look={[10, 10]} blink={blinkAt(F, 1)} />
          <Figure x={700} y={1080} s={1.15} coat={MUTED[0]} hair="none" mood="sly" headTilt={Math.sin(F * 0.3) * 8} look={[14, 0]} blink={blinkAt(F, 4)} />
          <Figure x={1860} y={1080} s={1.15} facing={-1} coat={MUTED[1]} hair="bun" hairColor="#3c3440" mood="sly" headTilt={Math.sin(F * 0.3 + 1) * 8} look={[-14, 0]} blink={blinkAt(F, 5)} />
        </Bubble>
      </g>
    );
  } },
  // 11 · story three: "They'll say no." she shakes her head and closes the door
  { from: 1068, to: 1148, z0: 1.0, z1: 1.05, render: (f) => {
    const F = f + 1068, shut = ramp(F, 1124, 1142), shake = F > 1110 && F < 1135 ? Math.sin((F - 1110) * 0.7) * 10 : 0;
    return (
      <g>
        <Cam cx={1280} cy={720} z={1}><Stairwell f={F} plate={1} blur /></Cam>
        <Bubble id="b3" x={1280} y={640} w={1800} h={1100} tx={2100} ty={1300} k={pop(F, 1071, 14)}>
          <rect x={1520 - 100} y={1080 - 380} width={200} height={380} fill={mix(DOORLIGHT, "#0b0f1a", shut)} stroke={INK} strokeWidth={6} />
          <rect x={1520 - 100} y={1080 - 380} width={200 * shut} height={380} fill="#3b2f2a" stroke={INK} strokeWidth={5} />
          {shut < 0.85 && <Neighbor x={1500} y={1080} s={1.4} facing={-1} mood="sly" headTilt={shake} look={[-10, 0]} blink={blinkAt(F, 3)} />}
          <Carrier n={2} x={820} y={1080} s={1.2} mood={F > 1130 ? "sad" : "worried"} look={[14, -8]} />
        </Bubble>
      </g>
    );
  } },
  // 12 · "and that would feel so awkward": back outside, you cringe; the clouds shrink away
  { from: 1148, to: 1230, z0: 1.02, z1: 1.1, render: (f) => {
    const F = f + 1148;
    return (
      <Cam cx={1500} cy={onStairs(1500) - 300} z={2.6}>
        <Stairwell f={F} plate={1} blur />
        <Carrier n={6} x={1500} y={onStairs(1500)} s={0.95} mood="worried" sweat={1} headTilt={-8} look={[-14, 6]} blink={blinkAt(F, 1)} sway={Math.sin(F * 0.14) * 1.4} />
      </Cam>
    );
  } },
  // 13 · scientists tested these stories: the three clouds in glass jars on a lab bench
  { from: 1230, to: 1318, z0: 1.0, z1: 1.07, render: (f) => {
    const F = f + 1230;
    const jar = (x: number, i: number, kid: React.ReactNode) => (
      <Jar x={x} y={980}><g transform={`translate(0 ${-125 + Math.sin(F * 0.08 + i) * 8})`}><Bubble id={`j${i}`} x={0} y={0} w={150} h={110} tx={0} ty={60} k={pop(F, 1236 + i * 6, 12)}>{kid}</Bubble></g></Jar>
    );
    return (
      <Cam cx={1280} cy={720} z={1}>
        <Lab f={F} />
        {jar(980, 0, null)}{jar(1280, 1, null)}{jar(1580, 2, null)}
        <Figure x={2050} y={1330} s={1.15} facing={-1} coat="#5a6a8a" labCoat glasses hair="none" mood="neutral" armR={60} elbowR={-50} holdR={<Clipboard />} look={[-14, -4]} blink={blinkAt(F, 6)} headTilt={F > 1266 ? 6 : 0} />
      </Cam>
    );
  } },
  // 14 · in one study, people asked strangers for small favors (street, a passer-by walks up)
  { from: 1318, to: 1450, z0: 1.0, z1: 1.06, render: (f) => {
    const F = f + 1318, px = lerp(2300, 1500, eio(ramp(F, 1330, 1415)));
    return (
      <Cam cx={1280} cy={720} z={1}>
        <Street f={F} />
        <You x={980} y={STREET_G} s={1.15} mood={F > 1410 ? "happy" : "worried"} armR={F > 1375 ? 85 : 55} elbowR={-40} holdR={<Clipboard />} look={[14, -2]} blink={blinkAt(F, 1)} />
        <Figure x={px} y={STREET_G} s={1.15} facing={-1} coat={MUTED[2]} hair="tuft" mood="neutral" walk={px > 1505 ? F * 0.25 : 0} look={[-12, 0]} blink={blinkAt(F, 7)} />
      </Cam>
    );
  } },
  // 15 · they guessed they'd need about twice as many people… (a long imagined queue; half of it fades)
  { from: 1450, to: 1588, z0: 1.0, z1: 1.05, render: (f) => {
    const F = f + 1450;
    return (
      <Cam cx={1350} cy={720} z={1}>
        <Street f={F} />
        <You x={360} y={STREET_G} s={1.0} mood="worried" armR={55} elbowR={-40} holdR={<Clipboard />} look={[14, -2]} blink={blinkAt(F, 1)} />
        {Array.from({ length: 10 }).map((_, i) => {
          const appear = pop(F, 1457 + i * 4.5, 10), gone = i >= 5 ? ramp(F, 1551 + (i - 5) * 3, 1566 + (i - 5) * 3) : 0;
          const op = (i < 5 ? lerp(0.35, 1, ramp(F, 1548, 1566)) : 0.35) * (1 - gone);
          return (
            <g key={i} opacity={op} transform={`translate(${620 + i * 195} ${STREET_G}) scale(${appear}) translate(${-(620 + i * 195)} ${-STREET_G})`}>
              <Figure x={620 + i * 195} y={STREET_G} s={0.92} facing={-1} coat={MUTED[i]} hair={i % 3 === 0 ? "bun" : i % 3 === 1 ? "tuft" : "none"} hairColor="#3c3440" look={[-10, 0]} blink={blinkAt(F, 10 + i)} />
            </g>
          );
        })}
      </Cam>
    );
  } },
  // 16 · way more strangers said yes than they thought: the real five nod and wave; you light up
  { from: 1588, to: 1688, z0: 1.02, z1: 1.08, render: (f) => {
    const F = f + 1588;
    return (
      <Cam cx={1100} cy={760} z={1.15}>
        <Street f={F} />
        <You x={360} y={STREET_G} s={1.0} mood={F > 1630 ? "happy" : "surprised"} armR={55} elbowR={-40} holdR={<Clipboard />} look={[14, -6]} blink={blinkAt(F, 1)} />
        {Array.from({ length: 5 }).map((_, i) => {
          const yes = ramp(F, 1612 + i * 5, 1624 + i * 5);
          return <Figure key={i} x={620 + i * 195} y={STREET_G} s={0.92} facing={-1} coat={MUTED[i]} hair={i % 3 === 0 ? "bun" : i % 3 === 1 ? "tuft" : "none"} hairColor="#3c3440" mood={yes > 0.5 ? "happy" : "neutral"} armL={lerp(-10, 150, yes)} elbowL={lerp(0, -20, yes)} headTilt={yes > 0.5 ? Math.sin((F - i * 4) * 0.4) * 5 : 0} look={[-10, 0]} blink={blinkAt(F, 10 + i)} />;
        })}
      </Cam>
    );
  } },
  // 17 · in other studies, the people who helped… (a stranger takes your photo in the park; flash on "helped")
  { from: 1688, to: 1776, z0: 1.0, z1: 1.06, render: (f) => {
    const F = f + 1688, flash = F >= 1741 && F < 1745 ? 1 : 0, photo = eout(ramp(F, 1748, 1768));
    return (
      <Cam cx={1280} cy={760} z={1.1}>
        <Park f={F} />
        <You x={900} y={STREET_G} s={1.15} mood="happy" armL={150} elbowL={-30} look={[14, -4]} blink={blinkAt(F, 1)} />
        <Helper x={1650} y={STREET_G} s={1.15} facing={-1} mood={F > 1752 ? "happy" : "neutral"} armR={85} elbowR={-55} holdR={<InstantCam flash={flash} />} look={[-12, -2]} blink={blinkAt(F, 8)} />
        {photo > 0 && <g transform={`translate(${1520} ${STREET_G - 360 + photo * 70})`}><rect x={-34} y={-10} width={68} height={78} fill="#f4efe4" stroke={INK} strokeWidth={4} /><rect x={-26} y={-2} width={52} height={50} fill={mix("#2b3346", "#e3a83b", photo)} /></g>}
        {flash > 0 && <rect x={0} y={0} width={VW} height={VH} fill="#fffbe6" opacity={0.55} />}
      </Cam>
    );
  } },
  // 18 · …felt happier, and less bothered, than the askers expected: your imagined grumpy helper pops; the real one beams
  { from: 1776, to: 1876, z0: 1.02, z1: 1.08, render: (f) => {
    const F = f + 1776, burst = ramp(F, 1796, 1806);
    return (
      <Cam cx={1300} cy={700} z={1.3}>
        <Park f={F} blur />
        <You x={980} y={STREET_G} s={1.15} mood={F > 1830 ? "surprised" : "neutral"} look={[14, -10]} blink={blinkAt(F, 1)} />
        <Helper x={1600} y={STREET_G} s={1.15} facing={-1} mood="happy" armR={85} elbowR={-55} holdR={<InstantCam />} headTilt={Math.sin(F * 0.2) * 3} look={[-12, -2]} blink={blinkAt(F, 8)} />
        {burst < 1 && (
          <g opacity={1 - burst}>
            <Bubble id="grump" x={1000} y={360} w={460} h={330} tx={980} ty={760} k={1 + burst * 0.3}>
              <Helper x={1000} y={520} s={0.55} facing={-1} mood="sly" armL={40} elbowL={100} armR={40} elbowR={100} />
            </Bubble>
          </g>
        )}
        {burst > 0 && burst < 1 && Array.from({ length: 10 }).map((_, i) => { const a = i * 0.63; return <circle key={i} cx={1000 + Math.cos(a) * 260 * burst} cy={360 + Math.sin(a) * 200 * burst} r={14 * (1 - burst)} fill={BUBBLE} stroke={INK} strokeWidth={4} />; })}
      </Cam>
    );
  } },
  // 19 · and the "weak" story? the old cloud: you, small, with pointing onlookers
  { from: 1876, to: 1936, z0: 1.0, z1: 1.05, render: (f) => {
    const F = f + 1876;
    return (
      <g>
        <Cam cx={1280} cy={720} z={1}><Office f={F} lamp={0.4} blur /></Cam>
        <Bubble id="weak2" x={1280} y={640} w={1500} h={950} tx={1280} ty={1300} k={pop(F, 1886, 12)}>
          <You x={1280} y={1000} s={0.7} mood="sad" look={[0, 10]} blink={blinkAt(F, 1)} />
          <Figure x={860} y={1000} s={1.0} coat={MUTED[0]} hair="none" mood="sly" armR={95} look={[14, 0]} />
          <Figure x={1700} y={1000} s={1.0} facing={-1} coat={MUTED[1]} hair="bun" hairColor="#3c3440" mood="sly" armR={95} look={[-14, 0]} />
        </Bubble>
      </g>
    );
  } },
  // 20 · asked for advice on something hard: you at the desk, a tangled knot under the lamp, scratching your head
  { from: 1936, to: 2018, z0: 1.0, z1: 1.07, render: (f) => {
    const F = f + 1936;
    return (
      <Cam cx={1350} cy={760} z={1.15}>
        <Office f={F} />
        <You x={1180} y={1330} s={1.15} mood="worried" armR={150} elbowR={-110} headTilt={6} look={[14, 10]} blink={blinkAt(F, 1)} />
        <rect x={700} y={DESK_Y} width={1300} height={46} rx={8} fill="#5a4636" stroke={INK} strokeWidth={6} />
        <Knot x={1500} y={DESK_Y} f={F} s={1.1} />
        <Coworker x={2150} y={1330} s={1.15} facing={-1} mood="neutral" look={[-10, 6]} blink={blinkAt(F, 9)} />
      </Cam>
    );
  } },
  // 21 · the person they asked thought they were smarter, not weaker: in the coworker's cloud you stand tall, a bulb lights
  { from: 2018, to: 2148, z0: 1.0, z1: 1.06, render: (f) => {
    const F = f + 2018, on = ramp(F, 2070, 2080), grow = lerp(0.6, 1.0, eout(ramp(F, 2098, 2112)));
    return (
      <Cam cx={1500} cy={700} z={1.15}>
        <Office f={F} blur />
        <You x={1180} y={1330} s={1.15} facing={1} mood={F < 2060 ? "surprised" : "happy"} armR={70} elbowR={-30} look={[16, -4]} blink={blinkAt(F, 1)} />
        <Coworker x={2050} y={1330} s={1.15} facing={-1} mood="happy" headTilt={F > 2066 ? Math.sin((F - 2066) * 0.35) * 5 : 0} look={[-12, -4]} blink={blinkAt(F, 9)} />
        <Bubble id="smart" x={1650} y={420} w={720} h={520} tx={2030} ty={830} k={pop(F, 2040, 14)}>
          <You x={1650} y={600} s={0.75 * grow} mood="happy" armL={F > 2075 ? 150 : -10} />
          <Bulb x={1650} y={600 - 400 * 0.75 * grow - 70} on={on} s={0.8} />
        </Bubble>
      </Cam>
    );
  } },
  // 22 · so you expected a sigh, a no, and a weird look: three clouds over you on the stairs
  { from: 2148, to: 2308, z0: 1.0, z1: 1.06, render: (f) => {
    const F = f + 2148;
    const mini = (mood: "sly" | "sad", tilt: number, puff: number) => (
      <g><Neighbor x={0} y={60} s={0.42} facing={-1} mood={mood} headTilt={tilt} /><Puff x={-26} y={-110} t={puff} /></g>
    );
    const bub = (i: number, at: number, kid: React.ReactNode) => (
      <Bubble id={`e${i}`} x={720 + i * 360} y={420 - (i % 2) * 70} w={300} h={230} tx={760} ty={onStairs(760) - 420} k={pop(F, at, 12)}>
        <g transform={`translate(${720 + i * 360} ${420 - (i % 2) * 70})`}>{kid}</g>
      </Bubble>
    );
    return (
      <Cam cx={1280} cy={720} z={1}>
        <Stairwell f={F} plate={1} />
        <Carrier n={6} x={760} y={onStairs(760)} s={0.95} mood="worried" look={[10, -12]} blink={blinkAt(F, 1)} sway={Math.sin(F * 0.12)} />
        <Neighbor x={DOOR_X - 30} y={SY1} s={0.9} facing={-1} armR={78} elbowR={-10} look={[-8, 8]} blink={blinkAt(F, 2)} />
        {bub(0, 2191, mini("sly", 0, ramp(F, 2195, 2225)))}
        {bub(1, 2227, mini("sly", F > 2230 ? Math.sin(F * 0.7) * 9 : 0, 0))}
        {bub(2, 2261, mini("sly", 14, 0))}
      </Cam>
    );
  } },
  // 23 · what you usually get: a yes, a smile… she comes down the stairs; your clouds pop
  { from: 2308, to: 2400, z0: 1.0, z1: 1.05, render: (f) => {
    const F = f + 2308, nx = lerp(DOOR_X - 30, 1250, eio(ramp(F, 2312, 2380)));
    const gone = (at: number) => 1 - ramp(F, at, at + 8);
    return (
      <Cam cx={1180} cy={720} z={1.05}>
        <Stairwell f={F} plate={1} />
        <Carrier n={6} x={760} y={onStairs(760)} s={0.95} mood={F > 2390 ? "happy" : "surprised"} look={[12, -10]} blink={blinkAt(F, 1)} sway={Math.sin(F * 0.12)} />
        <Neighbor x={nx} y={onStairs(nx)} s={0.95} facing={-1} walk={nx > 1260 ? F * 0.24 : 0} mood={F > 2350 ? "happy" : "neutral"} headTilt={F > 2352 && F < 2375 ? Math.sin((F - 2352) * 0.5) * 7 : 0} look={[-12, 8]} blink={blinkAt(F, 2)} />
        {[0, 1, 2].map((i) => gone(2340 + i * 14) > 0 && <g key={i} opacity={gone(2340 + i * 14)}><Bubble id={`g${i}`} x={720 + i * 360} y={420 - (i % 2) * 70} w={300} h={230} tx={760} ty={onStairs(760) - 420} k={1 + (1 - gone(2340 + i * 14)) * 0.3} /></g>)}
      </Cam>
    );
  } },
  // 24 · …and more respect: she takes half the stack
  { from: 2400, to: 2482, z0: 1.02, z1: 1.08, render: (f) => {
    const F = f + 2400, take = eio(ramp(F, 2420, 2450));
    return (
      <Cam cx={980} cy={onStairs(980) - 260} z={2.0}>
        <Stairwell f={F} plate={1} blur />
        <Carrier n={take > 0.5 ? 3 : 6} x={760} y={onStairs(760)} s={0.95} mood="happy" look={[12, -6]} blink={blinkAt(F, 1)} />
        <Carrier who={Neighbor} n={take > 0.5 ? 3 : 0} x={1180} y={onStairs(1180)} s={0.95} facing={-1} mood="happy" look={[-12, 0]} blink={blinkAt(F, 2)} />
        {take > 0 && take < 1 && <Stack x={lerp(852, 1088, take)} y={onStairs(760) - 150 - 186 - Math.sin(take * Math.PI) * 60} n={3} />}
      </Cam>
    );
  } },
  // 25 · next time your hands are full… try five easy words: close-up, you take a breath
  { from: 2482, to: 2595, z0: 1.02, z1: 1.09, render: (f) => {
    const F = f + 2482;
    return (
      <Cam cx={1500} cy={onStairs(1500) - 300} z={2.6}>
        <Stairwell f={F} plate={1} blur />
        <Carrier n={6} x={1500} y={onStairs(1500)} s={0.95} mood={F > 2525 ? "neutral" : "worried"} look={F > 2530 ? [14, -14] : [0, 6]} bob={Math.sin(F * 0.08) * 4} blink={blinkAt(F, 1)} sway={Math.sin(F * 0.12)} />
      </Cam>
    );
  } },
  // 26 · "Can you help me out?" you ask up the stairs; she smiles and comes to help
  { from: 2595, to: 2650, z0: 1.0, z1: 1.05, render: (f) => {
    const F = f + 2595, talk = F >= 2599 && F < 2626 && Math.floor(F / 4) % 2 === 0;
    return (
      <Cam cx={1650} cy={560} z={1.4}>
        <Stairwell f={F} plate={1} />
        <Carrier n={6} x={1350} y={onStairs(1350)} s={0.95} mood={talk ? "surprised" : "happy"} look={[16, -16]} blink={blinkAt(F, 1)} sway={Math.sin(F * 0.12)} />
        <Neighbor x={DOOR_X - 60} y={SY1} s={0.95} facing={-1} mood={F > 2620 ? "happy" : "neutral"} armL={F > 2622 ? 120 : -10} elbowL={-20} look={[-14, 12]} blink={blinkAt(F, 2)} />
      </Cam>
    );
  } },
  // 27 · so… both of you climb, three boxes each, warm light
  { from: 2650, to: 2715, z0: 1.0, z1: 1.04, render: (f) => {
    const F = f + 2650, x = lerp(1250, 1500, eio(ramp(F, 2650, 2715)));
    return (
      <Cam cx={1500} cy={680} z={1.25}>
        <Stairwell f={F} plate={1} />
        <Carrier n={3} x={x} y={onStairs(x)} s={0.95} mood="happy" walk={F * 0.22} look={[12, -6]} blink={blinkAt(F, 1)} />
        <Carrier who={Neighbor} n={3} x={x + 260} y={onStairs(x + 260)} s={0.95} mood="happy" walk={F * 0.22 + 1} look={[10, -4]} blink={blinkAt(F, 2)} />
        <Dust f={F} n={40} />
      </Cam>
    );
  } },
  // 28 · …what are you still carrying alone? close on you at the top, holding one last box, looking at us
  { from: 2715, to: FILM_FRAMES, z0: 1.0, z1: 1.06, render: (f) => {
    const F = f + 2715;
    return (
      <Cam cx={2030} cy={SY1 - 260} z={2.5}>
        <Stairwell f={F} plate={1} blur />
        <Carrier n={1} x={2030} y={SY1} s={0.95} mood="neutral" look={F > 2722 ? [0, 4] : [-10, -2]} headTilt={F > 2722 ? -4 : 0} blink={blinkAt(F, 1)} />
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
