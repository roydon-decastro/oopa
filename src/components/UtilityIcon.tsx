/** A small line icon for electricity or water, sized to the text next to it. */
export default function UtilityIcon({ utility }: { utility: "electricity" | "water" }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="mr-0.5 inline-block size-[1em] align-[-0.125em]" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
      <path d={utility === "electricity" ? "M9 1.5 3.5 9H8l-1 5.5L12.5 7H8L9 1.5Z" : "M8 1.5C5.5 4.8 3.5 7.2 3.5 9.8a4.5 4.5 0 0 0 9 0C12.5 7.2 10.5 4.8 8 1.5Z"} />
    </svg>
  );
}
