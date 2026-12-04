import { RADIUS_OPTIONS, type RadiusKm } from './searchParams';

// Ring radii grow with the square root of the distance, so 50 km does not dwarf 5 km.
const MAX_RING = 86;
const ringRadius = (km: number) => (Math.sqrt(km) / Math.sqrt(50)) * MAX_RING;
// Each label sits at its own angle, so the labels of the close inner rings do not collide.
const LABEL_ANGLE: Record<RadiusKm, number> = { 5: -90, 10: -58, 20: -38, 50: -24 };
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Radar illustration of the search radius: the ring of the chosen radius is highlighted. */
export function RadarRings({
  selected,
  className = '',
}: {
  selected: RadiusKm;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 200 200"
      aria-hidden
      className={`pointer-events-none overflow-visible ${className}`}
    >
      {[...RADIUS_OPTIONS].reverse().map((km) => {
        const r = ringRadius(km);
        const active = km === selected;
        return (
          <g key={km}>
            <circle
              cx="100"
              cy="100"
              r={r}
              fill={active ? 'var(--color-petrol-tint)' : 'var(--color-paper)'}
              stroke={active ? 'var(--color-petrol)' : 'var(--color-line)'}
              strokeWidth={active ? 0.9 : 0.5}
              className="transition-[fill,stroke] duration-300"
            />
            <text
              x={100 + r * Math.cos(toRad(LABEL_ANGLE[km]))}
              y={100 + r * Math.sin(toRad(LABEL_ANGLE[km]))}
              dx="2"
              dy="-1"
              fontSize="5"
              fill={active ? 'var(--color-petrol)' : 'var(--color-ink-muted)'}
              fontWeight={active ? 600 : 400}
              className="max-lg:hidden"
            >
              {km} km
            </text>
          </g>
        );
      })}
      <circle
        cx="100"
        cy="100"
        r="3.2"
        fill="var(--color-petrol)"
        stroke="#fff"
        strokeWidth="1.4"
      />
    </svg>
  );
}
