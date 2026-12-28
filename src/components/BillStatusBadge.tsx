import { BILL_STATUS, type BillStatus } from "@/lib/bill";

export default function BillStatusBadge({ status, isOwner = false }: { status: BillStatus; isOwner?: boolean }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${BILL_STATUS[status].style}`}>
      {isOwner && status === "marked" ? "Payment to confirm" : isOwner && status === "unpaid" ? "Unpaid" : BILL_STATUS[status].label}
    </span>
  );
}
