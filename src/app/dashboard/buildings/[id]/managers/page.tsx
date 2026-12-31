import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import Managers from "@/components/Managers";
import { db } from "@/db";
import { building } from "@/db/schema";
import { isUuid } from "@/lib/booking";
import { managesBuilding } from "@/lib/manage";
import { requireOwner } from "@/lib/session";

export const metadata = { title: "Managers · Athom" };

export default async function BuildingManagers({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await requireOwner(`/dashboard/buildings/${id}/managers`);
  const b = isUuid(id) && await db.query.building.findFirst({
    where: and(eq(building.id, id), managesBuilding(user.id)), columns: { name: true }, with: { owner: { columns: { id: true, name: true, email: true } } },
  });
  if (!b) notFound();
  return <Managers place={{ kind: "building", id }} name={b.name} owner={b.owner} userId={user.id} back={{ href: `/dashboard/buildings/${id}`, label: b.name }} />;
}
