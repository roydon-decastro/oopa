export const formatPHP = (n: number) =>
  new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 }).format(n);

/** "₱25,000/mo", "₱3,000/bed/mo" or "₱2,500/night". */
export const priceLabel = (p: { type: string; monthlyRentPhp: number; nightlyRatePhp: number | null; bedsTotal?: number | null }) =>
  p.type === "bnb" ? `${formatPHP(p.nightlyRatePhp ?? 0)}/night` : `${formatPHP(p.monthlyRentPhp)}${p.bedsTotal != null ? "/bed" : ""}/mo`;
