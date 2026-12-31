/**
 * The home page picture: Mayon and the rice terraces behind sliding capiz-shell window panels, the Filipino
 * cousin of the Japanese shoji screen. The two middle panels slide open once on load (see .capiz-* in globals.css).
 */
const COLS = 4, ROWS = 10, CELL = 45, PANEL_W = 180, H = 520, RAIL = 28;

function Panel({ x, className, dim = false }: { x: number; className?: string; dim?: boolean }) {
  return (
    <g className={className}>
      <g transform={`translate(${x} ${RAIL})`}>
        <rect width={PANEL_W} height={H - RAIL * 2} fill={dim ? "#d9d6c9" : "#e9e7dc"} fillOpacity="0.93" />
        {Array.from({ length: COLS * ROWS }, (_, i) => {
          // Every shell is a slightly different shade, as in a real capiz window.
          const n = (i * 37 + x) % 11;
          return <rect key={i} x={(i % COLS) * CELL} y={Math.floor(i / COLS) * (464 / ROWS)} width={CELL} height={464 / ROWS} fill={n < 4 ? "#fbfaf3" : n < 7 ? "#dcd8c8" : "#efe6d8"} fillOpacity={0.25 + n * 0.05} />;
        })}
        {Array.from({ length: COLS - 1 }, (_, i) => <path key={i} d={`M${(i + 1) * CELL} 0V464`} stroke="#9a7d59" strokeWidth="2" />)}
        {Array.from({ length: ROWS - 1 }, (_, i) => <path key={i} d={`M0 ${(i + 1) * (464 / ROWS)}H${PANEL_W}`} stroke="#9a7d59" strokeWidth="2" />)}
        <rect x="4" y="4" width={PANEL_W - 8} height="456" fill="none" stroke="#7d6243" strokeWidth="8" />
      </g>
    </g>
  );
}

export default function CapizWindow({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 720 600" role="img" aria-label="A capiz-shell window sliding open to a view of Mayon Volcano over rice terraces" className={className}>
      <rect width="720" height={H} fill="#dfe0d6" />
      <circle cx="452" cy="150" r="54" fill="#b9573f" />
      <path d="M362 172C350 150 338 146 330 126S296 104 270 108 226 96 206 78C236 78 246 88 274 88S330 90 346 112 366 146 374 172Z" fill="#f4f4ee" />
      <path d="M150 372C250 332 306 250 344 178Q352 168 364 170 376 168 384 180C420 252 480 334 600 372Z" fill="#7b8c98" />
      <path d="M0 356C120 330 250 352 360 344S600 336 720 350V520H0Z" fill="#a9b39b" />
      <path d="M0 392C150 366 270 398 400 380S620 372 720 388V520H0Z" fill="#8b9a78" />
      <path d="M0 424C140 402 300 432 430 412S640 408 720 420V520H0Z" fill="#6d7f5d" />
      <path d="M0 458C160 436 300 464 440 446S650 442 720 452V520H0Z" fill="#506247" />
      <path d="M0 392C150 366 270 398 400 380S620 372 720 388M0 424C140 402 300 432 430 412S640 408 720 420M0 458C160 436 300 464 440 446S650 442 720 452" fill="none" stroke="#dfe0d6" strokeWidth="2.5" />

      <Panel x={0} className="capiz-left" dim />
      <Panel x={540} className="capiz-right" dim />
      <Panel x={0} />
      <Panel x={540} />

      <path d={`M0 0H720V${RAIL}H0ZM0 ${H - RAIL}H720V${H}H0Z`} fill="#7d6243" />
      <path d={`M0 ${RAIL - 7}H720M0 ${H - RAIL + 7}H720`} stroke="#5f4a32" strokeWidth="2" />

      {/* Sill, with an anahaw leaf in a stoneware jar */}
      <path d="M0 520H720V542H0Z" fill="#a98a62" />
      <path d="M0 542H720V600H0Z" fill="#e3e1d7" />
      <path d="M0 542H720V549H0Z" fill="#c6c2b3" />
      <g>
        <path d="M600 446C598 400 588 360 566 316" fill="none" stroke="#33402e" strokeWidth="4" />
        <path d="M604 446C606 410 616 384 634 360" fill="none" stroke="#33402e" strokeWidth="3" />
        <path d="M566 322 498 330 514 306 482 292 512 280 494 250 526 252 526 218 552 238 570 206 584 238 612 220 610 254 640 254 622 282 648 298 616 306 628 332Z" fill="#3f5138" />
        <path d="M566 322 498 330M566 322 482 292M566 322 494 250M566 322 526 218M566 322 570 206M566 322 612 220M566 322 640 254M566 322 648 298M566 322 628 332" stroke="#71835f" strokeWidth="1.5" />
        <path d="M634 362 606 356 616 342 610 326 628 330 640 312 648 332 668 330 660 348 670 362Z" fill="#5b6f4f" />
        <path d="M586 440H618V454C650 466 648 520 628 520H576C556 520 554 466 586 454Z" fill="#33352f" />
        <path d="M563 482C590 490 616 490 641 482" fill="none" stroke="#6b6d63" strokeWidth="2" />
      </g>
    </svg>
  );
}
