import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import Managers from "@/components/Managers";
import { db } from "@/db";
import { property } from "@/db/schema";
import { isUuid } from "@/lib/booking";
import { manages } from "@/lib/manage";
import { requireOwner } from "@/lib/session";

export const metadata = { title: "Managers · Athom" };

export default async function PropertyManagers({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await requireOwner(`/dashboard/properties/${id}/managers`);
  const p = isUuid(id) && await db.query.property.findFirst({
    where: and(eq(property.id, id), manages(user.id)), columns: { title: true, buildingId: true }, with: { owner: { columns: { id: true, name: true, email: true } } },
  });
  if (!p) notFound();
  if (p.buildingId) redirect(`/dashboard/buildings/${p.buildingId}/managers`);
  return <Managers place={{ kind: "property", id }} name={p.title} owner={p.owner} userId={user.id} back={{ href: "/dashboard", label: "My listings" }} />;
}
