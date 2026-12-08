/* Tileable fog texture: fractal noise turned into soft white alpha. stitchTiles keeps the edges seamless. */
const FOG = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='800' height='400'><filter id='f'><feTurbulence type='fractalNoise' baseFrequency='0.01 0.02' numOctaves='4' seed='27' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.86 0 0 0 0 0.9 0 0 0 0 1 1.7 0 0 0 -0.62'/></filter><rect width='100%' height='100%' filter='url(#f)'/></svg>",
)}")`;

const COLS = 12;
const ROWS = 5;
/* A fixed pseudo-random phase per tile, so server and client render the same markup. */
const phase = (i: number) => ((i * 7919) % 97) / 97;
const PHASES = Array.from({ length: COLS * ROWS }, (_, i) => phase(i));

/* Thinner fog over the text on the left, full fog over the heroes on the right. */
const TEXT_SIDE_FADE = "linear-gradient(to right, rgba(0,0,0,.3) 0%, rgba(0,0,0,.3) 40%, black 65%)";

/** A grid of fog tiles over its parent (which must be positioned); each tile's fog thins and thickens on its own. */
export function FogOfWar() {
  return (
    <div
      className="pointer-events-none absolute inset-0 grid grid-cols-12 grid-rows-5"
      style={{ maskImage: TEXT_SIDE_FADE, WebkitMaskImage: TEXT_SIDE_FADE }}
      aria-hidden
    >
      {PHASES.map((t, i) => (
        <span
          key={i}
          className="fog-tile border border-white/[.03]"
          style={{
            backgroundImage: FOG,
            backgroundPosition: `${-(i % COLS) * 60}px ${-Math.floor(i / COLS) * 50}px`,
            backgroundColor: "rgba(140,160,210,.18)",
            animation: `fog-tile ${6 + t * 6}s ease-in-out ${t * -10}s infinite`,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Fog over one hidden map tile, the same look as the lobby hero: a steady dim layer so the tile always reads as
 * hidden, and a fog layer on top that thins and thickens on the tile's own rhythm.
 */
export function FogTile({ index }: { index: number }) {
  const t = phase(index);
  return (
    <span className="pointer-events-none absolute inset-0" aria-hidden>
      <span className="absolute inset-0 bg-[rgba(10,20,51,.5)]" />
      <span
        className="fog-tile absolute inset-0"
        style={{
          backgroundImage: FOG,
          backgroundPosition: `${-(index % 8) * 70}px ${-Math.floor(index / 8) * 70}px`,
          backgroundColor: "rgba(140,160,210,.18)",
          animation: `fog-tile ${6 + t * 6}s ease-in-out ${t * -10}s infinite`,
        }}
      />
    </span>
  );
}
