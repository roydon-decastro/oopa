import { formatPHP } from "@/lib/format";
import { nightsLabel, type StayQuote } from "@/lib/stay";

/** The price breakdown of a short stay. */
export default function StayPrice({ quote: q }: { quote: StayQuote }) {
  const row = (label: string, value: number, bold = false) => (
    <div className={`flex justify-between gap-3 ${bold ? "border-t border-slate-200 pt-1 font-semibold" : ""}`}><dt>{label}</dt><dd>{formatPHP(value)}</dd></div>
  );
  return (
    <dl className="space-y-1 text-sm">
      {row(`${formatPHP(q.nightlyRatePhp)} × ${nightsLabel(q.nights)}`, q.nights * q.nightlyRatePhp)}
      {q.cleaningFeePhp > 0 && row("Cleaning fee", q.cleaningFeePhp)}
      {row("Total", q.totalPhp, true)}
      {q.downPaymentPhp > 0 && <>{row("Down payment once confirmed", q.downPaymentPhp)}{row("Balance by check-in", q.balancePhp)}</>}
      {q.depositPhp > 0 && row("Refundable deposit, on top", q.depositPhp)}
    </dl>
  );
}
