import { workspacePage, can } from "@/lib/page";
import { listPatients } from "@/lib/services/patients";
import { PatientsPanel } from "@/components/patients-panel";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";
import { rateLimit } from "@/lib/rate-limit";

function firstSearchValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function PatientsPage({
  params,
  searchParams,
}: {
  params: Promise<{ practiceSlug: string }>;
  searchParams: Promise<{ q?: string | string[]; status?: string | string[]; page?: string | string[] }>;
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
  const searchQuery = firstSearchValue(query.q).trim();
  const statusParam = firstSearchValue(query.status);
  const status = statusParam === "archived" || statusParam === "all" ? statusParam : "active";
  const requestedPage = Number.parseInt(firstSearchValue(query.page) || "1", 10);
  const result = await listPatients(workspace, {
    query: searchQuery,
    status,
    page: Number.isFinite(requestedPage) ? requestedPage : 1,
  });
  return (
    <PatientsPanel
      slug={workspace.slug}
      patients={result.patients.map((patient) => ({
        id: patient.id,
        fileId: patient.fileId,
        firstName: patient.firstName,
        surname: patient.surname,
        phone: patient.phone,
        status: patient.status,
        dateOfBirth: patient.dateOfBirth,
      }))}
      canCreate={can(workspace, "patients.create")}
      query={searchQuery}
      status={status}
      page={result.page}
      pageCount={result.pageCount}
      total={result.total}
      pageSize={result.pageSize}
    />
  );
}
