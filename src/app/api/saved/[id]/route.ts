import { MAX_SAVED, setSaved } from "@/lib/saved";

type Ctx = { params: Promise<{ id: string }> };

async function change({ params }: Ctx, on: boolean) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return new Response("Not found.", { status: 404 });
  if (!(await setSaved(id, on))) return new Response(`You can save up to ${MAX_SAVED} places. Remove one to add another.`, { status: 409 });
  return new Response(null, { status: 204 });
}

export const PUT = (_req: Request, ctx: Ctx) => change(ctx, true);
export const DELETE = (_req: Request, ctx: Ctx) => change(ctx, false);
