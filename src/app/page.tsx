import { redirect } from "next/navigation";
import { getSessionUser, isOperator, listMemberships, requiresMfa } from "@/lib/access";

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  if ((await requiresMfa(user.id)) && !user.twoFactorEnabled) redirect("/account/security");
  const memberships = (await listMemberships(user.id)).filter((item) => item.status === "active");
  if (memberships.length === 1) redirect(`/p/${memberships[0].slug}`);
  if (memberships.length > 1) redirect("/workspaces");
  if (await isOperator(user.id)) redirect("/operator");
  redirect("/no-access");
}
