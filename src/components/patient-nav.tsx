import Link from "next/link";
import { can, type Workspace } from "@/lib/access";
import { translate, type Messages } from "@/lib/i18n";

export function PatientNav({
  workspace,
  patientId,
  messages,
  current,
}: {
  workspace: Workspace;
  patientId: string;
  messages: Messages;
  current: string;
}) {
  const base = `/p/${workspace.slug}/patients/${patientId}`;
  const items = [
    { href: base, key: "overview", label: "patient.overview", show: true },
    { href: `${base}/history`, key: "history", label: "patient.history", show: can(workspace, "history.read") },
    { href: `${base}/assessments`, key: "assessments", label: "patient.assessments", show: can(workspace, "care.read") },
    { href: `${base}/sessions`, key: "sessions", label: "patient.sessions", show: can(workspace, "care.read") },
    { href: `${base}/soap`, key: "soap", label: "patient.soap", show: can(workspace, "care.read") },
    { href: `${base}/programmes`, key: "programmes", label: "patient.programmes", show: can(workspace, "programmes.read") },
    { href: `${base}/reassessments`, key: "reassessments", label: "patient.reassessments", show: can(workspace, "care.read") },
    { href: `${base}/compare`, key: "compare", label: "patient.compare", show: can(workspace, "care.read") },
    { href: `${base}/discharge`, key: "discharge", label: "patient.discharge", show: can(workspace, "care.read") },
    { href: `${base}/appointments`, key: "appointments", label: "patient.appointments", show: can(workspace, "appointments.read") },
    { href: `${base}/billing`, key: "billing", label: "patient.billing", show: can(workspace, "invoices.read") },
    { href: `${base}/attachments`, key: "attachments", label: "patient.attachments", show: can(workspace, "history.read") },
    { href: `${base}/reports`, key: "reports", label: "patient.reports", show: can(workspace, "reports.read") && can(workspace, "care.read") },
  ].filter((item) => item.show);

  return (
    <nav className="patient-nav">
      {items.map((item) => (
        <Link key={item.key} href={item.href} aria-current={current === item.key ? "page" : undefined}>
          {translate(messages, item.label)}
        </Link>
      ))}
    </nav>
  );
}
