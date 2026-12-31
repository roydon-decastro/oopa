/** Athom's mark: a rounded A that doubles as a doorway, in a black circle. The browser tab icon (public/icon.svg) is the same drawing. */
export default function Logo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden className={`shrink-0 ${className}`}>
      <circle cx="20" cy="20" r="20" fill="#000001" />
      <path d="M12 29V18a8 8 0 0 1 16 0v11h-4.5V18a3.5 3.5 0 0 0-7 0v2.5h7v3.8h-7V29Z" fill="#fff" />
    </svg>
  );
}
