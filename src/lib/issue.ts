import { z } from "zod";

// Issues and requests a renter raises with the owner. Safe to import from client components.

export const ISSUE_CATEGORIES = {
  plumbing: "Plumbing or water",
  electrical: "Electrical",
  appliance: "Appliance or aircon",
  structure: "Walls, roof, doors or windows",
  pests: "Pests",
  security: "Security or locks",
  neighbors: "Noise or neighbors",
  billing: "Rent or bills",
  request: "Request or question",
  other: "Something else",
} as const;
export type IssueCategory = keyof typeof ISSUE_CATEGORIES;
export const categoryLabel = (c: string) => ISSUE_CATEGORIES[c as IssueCategory] ?? ISSUE_CATEGORIES.other;

export type IssueStatus = "open" | "in_progress" | "resolved";
export const ISSUE_STATUS: Record<IssueStatus, { label: string; style: string; change: string }> = {
  open: { label: "Open", style: "bg-amber-100 text-amber-800", change: "reopened this" },
  in_progress: { label: "In progress", style: "bg-blue-100 text-blue-800", change: "started working on this" },
  resolved: { label: "Resolved", style: "bg-emerald-100 text-emerald-800", change: "marked this as resolved" },
};

/** What each side can change the status to. Only the owner can say that work has started. */
export function nextStatuses(status: IssueStatus, isOwner: boolean): IssueStatus[] {
  if (status === "resolved") return ["open"];
  return isOwner && status === "open" ? ["in_progress", "resolved"] : ["resolved"];
}

export const MAX_ISSUE_PHOTOS = 5;

export const IssueInput = z.object({
  category: z.enum(Object.keys(ISSUE_CATEGORIES) as [IssueCategory, ...IssueCategory[]], { message: "Choose what this is about." }),
  title: z.string().trim().min(3, "Write a short title, e.g. Kitchen sink is leaking.").max(120, "Keep the title under 120 characters."),
  description: z.string().trim().min(1, "Describe the issue or request.").max(3000, "Keep the description under 3,000 characters."),
});

export const IssueReply = z.string().trim().max(3000, "Keep your reply under 3,000 characters.");

export const issueTime = (d: Date) => d.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });
