import type { Terrain } from "@fogline/engine";
import type { ReactNode } from "react";

/*
 * Painted terrain art. Every tile is generated from its index, so tiles differ from each other
 * but a tile always looks the same across renders (and between server and client).
 */

function rng(seed: number) {
  let a = seed * 2654435761;
  const next = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let k = 0; k < 4; k++) next();
  return next;
}
const between = (r: () => number, lo: number, hi: number) => lo + r() * (hi - lo);

const LEAF = [
  ["#4c9152", "#255c2c"],
  ["#5aa35c", "#2c6a31"],
  ["#438a4a", "#1f5226"],
  ["#6aa84f", "#3a6b2a"],
];
const NEEDLE = [
  ["#3f8048", "#1c4a24"],
  ["#357544", "#173f1f"],
  ["#4a8a50", "#22502a"],
];

function LeafTree({ cx, cy, rad, fill, shade }: { cx: number; cy: number; rad: number; fill: string; shade: string }) {
  return (
    <g>
      <ellipse cx={cx + rad * 0.3} cy={cy + rad * 1.25} rx={rad * 0.9} ry={rad * 0.3} fill="#000" opacity=".25" />
      <rect x={cx - rad * 0.12} y={cy + rad * 0.4} width={rad * 0.24} height={rad * 0.8} fill="#4a3320" />
      <circle cx={cx} cy={cy} r={rad} fill={shade} />
      <circle cx={cx - rad * 0.2} cy={cy - rad * 0.2} r={rad * 0.72} fill={fill} />
    </g>
  );
}

function TieredPine({ x, base, h, fill, shade }: { x: number; base: number; h: number; fill: string; shade: string }) {
  const w = h * 0.36;
  return (
    <g>
      <ellipse cx={x + w * 0.4} cy={base} rx={w * 0.9} ry={w * 0.25} fill="#000" opacity=".25" />
      <rect x={x - 0.7} y={base - h * 0.18} width="1.4" height={h * 0.18} fill="#4a3320" />
      {[0, 1, 2].map((t) => {
        const tb = base - h * 0.15 - t * h * 0.25;
        const tw = w * (1 - t * 0.25);
        const tt = tb - h * 0.42;
        return (
          <g key={t}>
            <path d={`M${x} ${tt}L${x + tw} ${tb}H${x - tw}Z`} fill={shade} />
            <path d={`M${x} ${tt}L${x + tw * 0.1} ${tb}H${x - tw}Z`} fill={fill} />
          </g>
        );
      })}
    </g>
  );
}

function SmallPine({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g>
      <ellipse cx={x + s * 0.3} cy={y + s} rx={s * 0.5} ry={s * 0.16} fill="#000" opacity=".25" />
      <path d={`M${x} ${y - s}L${x + s * 0.55} ${y + s * 0.9}H${x - s * 0.55}Z`} fill="#22502a" />
      <path d={`M${x} ${y - s}L${x + s * 0.05} ${y + s * 0.9}H${x - s * 0.55}Z`} fill="#3f7d45" />
    </g>
  );
}

/** Mixed woods: pines and leafy trees on a jittered 3x3 grid, 7–9 trees per tile. */
function forest(seed: number): ReactNode {
  const r = rng(seed);
  const cells = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  for (let k = cells.length - 1; k > 0; k--) {
    const j = Math.floor(r() * (k + 1));
    [cells[k], cells[j]] = [cells[j], cells[k]];
  }
  cells.length = 7 + Math.floor(r() * 3);
  const trees = cells.map((c) => ({
    pine: r() > 0.5,
    x: 7 + (c % 3) * 13 + between(r, -3, 3),
    y: 10 + Math.floor(c / 3) * 11 + between(r, -2, 2),
    s: between(r, 0.7, 0.95),
    tone: Math.floor(r() * 12),
  }));
  return trees
    .sort((a, b) => a.y - b.y)
    .map((t, k) => {
      if (t.pine) {
        const [fill, shade] = NEEDLE[t.tone % NEEDLE.length];
        return <TieredPine key={k} x={t.x} base={t.y + 4} h={17 * t.s} fill={fill} shade={shade} />;
      }
      const [fill, shade] = LEAF[t.tone % LEAF.length];
      return <LeafTree key={k} cx={t.x} cy={t.y - 3} rad={5.5 * t.s} fill={fill} shade={shade} />;
    });
}

/** Crag: a rough rock peak, sometimes snow-capped, with small pines at its foot. */
function mountain(seed: number): ReactNode {
  const r = rng(seed);
  const cx = between(r, 17, 23);
  const h = between(r, 22, 28);
  const w = between(r, 11, 14);
  const snow = r() > 0.5;
  const top = 35 - h;
  const jag = (y: number) => y + between(r, -3, 3);
  const midX = cx + between(r, -w * 0.15, w * 0.25);
  const leftShoulder = jag(top + h * 0.5);
  const rightShoulder = jag(top + h * 0.45);
  const pines = Array.from({ length: 2 + Math.floor(r() * 3) }, () => {
    const s = between(r, 4, 6);
    return { x: between(r, 4, 36), s };
  });
  return (
    <>
      <ellipse cx="20" cy="35.5" rx="18" ry="3" fill="#000" opacity=".22" />
      <path d={`M${cx - w} 35L${cx - w * 0.5} ${leftShoulder}L${cx} ${top}L${midX} 35Z`} fill="#8e8578" />
      <path d={`M${cx} ${top}L${cx + w * 0.5} ${rightShoulder}L${cx + w} 35L${midX} 35Z`} fill="#575049" />
      {snow && (
        <path
          d={`M${cx} ${top}L${cx - w * 0.3} ${top + h * 0.3}L${cx - w * 0.12} ${top + h * 0.24}L${cx + w * 0.02} ${top + h * 0.34}L${cx + w * 0.14} ${top + h * 0.24}L${cx + w * 0.3} ${top + h * 0.3}Z`}
          fill="#f3f6fb"
        />
      )}
      {pines.map((p, k) => (
        <SmallPine key={k} x={p.x} y={36 - p.s} s={p.s} />
      ))}
    </>
  );
}

function plains(seed: number): ReactNode {
  const r = rng(seed);
  return [0, 1, 2].map((k) => {
    const x = between(r, 6, 34);
    const y = between(r, 8, 34);
    return (
      <path
        key={k}
        d={`M${x} ${y}l1.5-4M${x + 2} ${y}l0-5M${x + 4} ${y}l-1.5-4`}
        stroke="#4f7a35"
        strokeWidth="1"
        strokeLinecap="round"
      />
    );
  });
}

const WATER = (
  <path
    d="M5 14q4-3 8 0t8 0M18 26q4-3 8 0t8 0"
    fill="none"
    stroke="#cfe9ff"
    strokeWidth="1.2"
    strokeLinecap="round"
    opacity=".6"
  />
);

/** Painted art for one tile; `index` is the tile's position on the board. */
export function TerrainArt({ terrain, index }: { terrain: Terrain; index: number }) {
  const seed = index + 1;
  const art =
    terrain === "forest" ? forest(seed) : terrain === "hill" ? mountain(seed) : terrain === "plains" ? plains(seed) : WATER;
  return (
    <svg viewBox="0 0 40 40" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
      {art}
    </svg>
  );
}
