import { workspacePage, can } from "@/lib/page";
import { searchPatients } from "@/lib/services/patients";
import { PatientsPanel } from "@/components/patients-panel";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";
import { rateLimit } from "@/lib/rate-limit";

export default async function PatientsPage({
  params,
  searchParams,
}: {
  params: Promise<{ practiceSlug: string }>;
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const { practiceSlug } = await params;
  const query = await searchParams;
  const { workspace, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "patients.read")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  if (!rateLimit(`search:${workspace.user.id}`, 80, 60_000)) {
    return <Restricted title={translate(messages, "common.errorTitle")} lead={translate(messages, "errors.rateLimited")} />;
  }
  const rawQuery = Array.isArray(query.q) ? query.q[0] ?? "" : query.q ?? "";
  const searchQuery = rawQuery.trim();
  const status = query.status === "archived" || query.status === "all" ? query.status : "active";
  const patients = searchQuery ? await searchPatients(workspace, searchQuery, status) : [];
  return (
    <PatientsPanel
      slug={workspace.slug}
      patients={patients}
      canCreate={can(workspace, "patients.create")}
      query={searchQuery}
      status={status}
      searched={Boolean(searchQuery)}
    />
  );
}
