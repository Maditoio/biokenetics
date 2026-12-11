import { workspacePage, can } from "@/lib/page";
import { listAudit } from "@/lib/services/admin";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";

export default async function AuditPage({ params }: { params: Promise<{ practiceSlug: string }> }) {
  const { practiceSlug } = await params;
  const { workspace, prefs, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "admin.audit.read")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  const rows = await listAudit(workspace);
  return (
    <>
      <h1 className="page-title">{translate(messages, "audit.title")}</h1>
      <p className="page-lead">{translate(messages, "audit.lead")}</p>
      {rows.length === 0 ? (
        <div className="empty-state card">
          <h2 className="heading">{translate(messages, "audit.empty")}</h2>
        </div>
      ) : (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>{translate(messages, "audit.when")}</th>
                <th>{translate(messages, "audit.action")}</th>
                <th>{translate(messages, "audit.target")}</th>
                <th>{translate(messages, "audit.outcome")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const label = translate(messages, `audit.actions.${row.action}`);
                return (
                  <tr key={row.id}>
                    <td>{formatDateTime(row.createdAt, prefs.locale, workspace.timezone)}</td>
                    <td>{label === `audit.actions.${row.action}` ? row.action : label}</td>
                    <td>{row.targetType}</td>
                    <td>{row.outcome === "denied" ? translate(messages, "audit.denied") : translate(messages, "audit.success")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
