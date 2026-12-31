/** The round black arrow on a card that is a link. It turns to face right when the card is hovered. */
export default function ArrowBadge({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden className={`flex size-12 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white ${className}`}>
      <svg viewBox="0 0 16 16" className="size-4 transition-transform group-hover:rotate-45 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M3 13 13 3M5 3h8v8" />
      </svg>
    </span>
  );
}
