/** A small apartment building seen from the street: lit windows are occupied, dark ones are vacant. */
const FLOORS = 5, UNITS = 5;
const VACANT = new Set(["503", "402", "404", "201"]);

export default function BuildingElevation({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 560 420" role="img" aria-label="An apartment building with 21 of its 25 units occupied" className={className}>
      <circle cx="468" cy="82" r="38" fill="#c87a5c" />
      <path d="M30 40H410V420H30Z" fill="#e6e3d6" />
      <path d="M410 40 446 62V420H410Z" fill="#a9b39b" />
      <path d="M22 28H418V42H22Z" fill="#b9986c" />
      {Array.from({ length: FLOORS * UNITS }, (_, i) => {
        const floor = FLOORS - Math.floor(i / UNITS), n = (i % UNITS) + 1;
        const label = `${floor}0${n}`, x = 48 + (n - 1) * 71, y = 60 + (FLOORS - floor) * 70;
        const vacant = VACANT.has(label);
        return (
          <g key={label}>
            <rect x={x} y={y} width="58" height="42" fill={vacant ? "#465b3d" : (i * 7) % 5 < 2 ? "#f0d9a8" : "#f7ebcf"} />
            <path d={`M${x + 19.3} ${y}V${y + 42}M${x + 38.6} ${y}V${y + 42}M${x} ${y + 21}H${x + 58}`} stroke={vacant ? "#6d7f5d" : "#b9986c"} strokeWidth="1.5" />
            {!vacant && i % 4 === 1 && <path d={`M${x} ${y}H${x + 19.3}V${y + 42}H${x}Z`} fill="#8b9a78" />}
            <text x={x} y={y + 55} fontSize="10" fill="#525349">{label}</text>
          </g>
        );
      })}
      <path d="M492 420V268M492 340C466 332 454 306 456 280 482 288 494 312 492 340ZM492 312C516 304 528 280 526 254 502 262 490 286 492 312Z" fill="#6d7f5d" stroke="#6d7f5d" strokeWidth="3" />
    </svg>
  );
}
