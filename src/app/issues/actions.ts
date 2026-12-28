"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { db } from "@/db";
import { issue, issueMessage, property } from "@/db/schema";
import { sendEmail } from "@/lib/email";
import { ISSUE_STATUS, IssueInput, IssueReply, MAX_ISSUE_PHOTOS, categoryLabel, nextStatuses, type IssueStatus } from "@/lib/issue";
import { issueFor, rentedUnits } from "@/lib/issue-access";
import { checkPhotos, photosFrom } from "@/lib/photos";
import { requireUser } from "@/lib/session";
import { uploadPhoto } from "@/lib/storage";

export type IssueState = { error?: string; sent?: number } | undefined;

function photosError(files: File[]) {
  return files.length > MAX_ISSUE_PHOTOS ? `You can attach up to ${MAX_ISSUE_PHOTOS} photos.` : checkPhotos(files);
}

const upload = (files: File[], propertyId: string) => Promise.all(files.map((f) => uploadPhoto(f, `issues/${propertyId}`)));

const excerpt = (s: string) => (s.length > 300 ? `${s.slice(0, 300)}…` : s);

function revalidateIssue(id: string) {
  for (const p of [`/issues/${id}`, "/issues", "/dashboard/issues", "/dashboard"]) revalidatePath(p);
}

/** A renter or guest raises an issue or request about a place they rent. */
export async function createIssue(_prev: IssueState, formData: FormData): Promise<IssueState> {
  const { user } = await requireUser("/issues/new");
  const unit = (await rentedUnits(user.id)).find((u) => u.id === formData.get("propertyId"));
  if (!unit) return { error: "Choose a place you're renting." };
  const parsed = IssueInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const files = photosFrom(formData);
  const photoErr = photosError(files);
  if (photoErr) return { error: photoErr };
  const d = parsed.data;
  const urgent = formData.get("urgent") === "on";

  const photos = await upload(files, unit.id);
  const [row] = await db.insert(issue).values({ ...d, urgent, photos, propertyId: unit.id, renterId: user.id }).returning({ id: issue.id });
  revalidateIssue(row.id);
  after(async () => {
    const p = await db.query.property.findFirst({ where: eq(property.id, unit.id), columns: { id: true }, with: { owner: { columns: { email: true } } } });
    if (!p) return;
    await sendEmail({
      to: p.owner.email,
      subject: `${urgent ? "Urgent issue" : "New issue"}: ${d.title} (${unit.title})`,
      heading: `${user.name} raised an issue at ${unit.title}`,
      lines: [`${categoryLabel(d.category)}: ${d.title}`, excerpt(d.description)],
      cta: { label: "View and reply", path: `/issues/${row.id}` },
    });
  });
  redirect(`/issues/${row.id}?sent=1`);
}

/** Either side replies. */
export async function replyToIssue(id: string, prev: IssueState, formData: FormData): Promise<IssueState> {
  const { user } = await requireUser(`/issues/${id}`);
  const row = await issueFor(id, user.id);
  if (!row) return { error: "Issue not found." };
  const body = IssueReply.safeParse(formData.get("body") ?? "");
  if (!body.success) return { error: body.error.issues[0].message };
  const files = photosFrom(formData);
  if (!body.data && !files.length) return { error: "Write a reply or attach a photo." };
  const photoErr = photosError(files);
  if (photoErr) return { error: photoErr };

  const photos = await upload(files, row.property.id);
  await db.insert(issueMessage).values({ issueId: row.id, authorId: user.id, body: body.data, photos });
  await db.update(issue).set({ updatedAt: new Date() }).where(eq(issue.id, row.id));
  revalidateIssue(row.id);
  after(() => sendEmail({
    to: (row.isOwner ? row.renter : row.property.owner).email,
    subject: `Reply: ${row.title} (${row.property.title})`,
    heading: `${user.name} replied about "${row.title}"`,
    lines: [body.data ? excerpt(body.data) : "They attached photos."],
    cta: { label: "View and reply", path: `/issues/${row.id}` },
  }));
  return { sent: (prev?.sent ?? 0) + 1 };
}

/** The owner starts work or resolves it; the renter can resolve it too. Either can reopen it. */
export async function setIssueStatus(id: string, status: IssueStatus): Promise<IssueState> {
  const { user } = await requireUser(`/issues/${id}`);
  const row = await issueFor(id, user.id);
  if (!row) return { error: "Issue not found." };
  const stale = { error: "The other side just changed this issue. Reload the page to see the latest." };
  if (!nextStatuses(row.status, row.isOwner).includes(status)) return stale;
  // Only from the status we just checked, so two people clicking at once don't both record a change.
  const done = await db.update(issue).set({ status }).where(and(eq(issue.id, row.id), eq(issue.status, row.status))).returning({ id: issue.id });
  if (!done.length) return stale;
  await db.insert(issueMessage).values({ issueId: row.id, authorId: user.id, status });
  revalidateIssue(row.id);
  after(() => sendEmail({
    to: (row.isOwner ? row.renter : row.property.owner).email,
    subject: `${ISSUE_STATUS[status].label}: ${row.title} (${row.property.title})`,
    heading: `${user.name} ${ISSUE_STATUS[status].change}`,
    lines: [
      `${row.title}, at ${row.property.title}.`,
      ...(status === "resolved" ? ["If it isn't fixed, open the issue and click Reopen."] : []),
    ],
    cta: { label: "View the issue", path: `/issues/${row.id}` },
  }));
}
