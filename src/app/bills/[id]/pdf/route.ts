import { billFor } from "@/lib/bill-access";
import { billSheet } from "@/lib/bill";
import { billPdf } from "@/lib/bill-pdf";
import { getSession } from "@/lib/session";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  const found = session && await billFor((await params).id, session.user.id);
  if (!found) return new Response("Bill not found.", { status: 404 });
  const { bill, unit, accountName } = found;
  const pdf = await billPdf(billSheet(bill, unit, accountName));
  const name = `${bill.utility}-bill-${unit.unitLabel ?? unit.title}-${bill.readingDate.slice(0, 7)}`.replace(/[^A-Za-z0-9-]+/g, "-");
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
