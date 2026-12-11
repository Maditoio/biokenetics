import { notFound } from "next/navigation";
import { requireWorkspace, can, listMemberships } from "./access";
import { readPreferences } from "./preferences";
import { getMessages } from "./i18n";
import { AppError } from "./errors";

export async function workspacePage(slug: string) {
  const workspace = await requireWorkspace(slug);
  const prefs = await readPreferences();
  const messages = getMessages(prefs.locale);
  const memberships = (await listMemberships(workspace.user.id)).filter((item) => item.status === "active");
  return { workspace, prefs, messages, memberships };
}

export function missing(error: unknown): never {
  if (error instanceof AppError && error.status === 404) notFound();
  throw error;
}

export { can };
