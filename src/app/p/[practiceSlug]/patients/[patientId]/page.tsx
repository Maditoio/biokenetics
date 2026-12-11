import Link from "next/link";
import { workspacePage, can, missing } from "@/lib/page";
import { getPatient } from "@/lib/services/patients";
import { patientTimeline } from "@/lib/services/clinical";
import { PatientNav } from "@/components/patient-nav";
import { PatientHeaderActions } from "@/components/patient-actions";
import { StatusPill } from "@/components/ui";
import { statusLabel, translate } from "@/lib/i18n";
import { formatDate } from "@/lib/format";

export default async function PatientOverviewPage({
  params,
}: {
  params: Promise<{ practiceSlug: string; patientId: string }>;
}) {
  const { practiceSlug, patientId } = await params;
  const { workspace, prefs, messages } = await workspacePage(practiceSlug);
  let patient;
  try {
    patient = await getPatient(workspace, patientId);
  } catch (error) {
    missing(error);
  }
  const timeline = await patientTimeline(workspace, patientId).catch(() => []);

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {patient.firstName} {patient.surname}
          </h1>
          <p className="page-lead">
            {translate(messages, "common.fileId")} {patient.fileId}
          </p>
        </div>
        <StatusPill status={patient.status} messages={messages} />
      </div>
      <PatientNav workspace={workspace} patientId={patientId} messages={messages} current="overview" />
      <div className="card stack">
        <h2 className="heading">{translate(messages, "patient.identifiers")}</h2>
        <p>
          {translate(messages, "patients.dob")}: {formatDate(patient.dateOfBirth, prefs.locale, workspace.timezone)}
        </p>
        {patient.phone ? (
          <p>
            {translate(messages, "patients.contact")}: {patient.phone}
          </p>
        ) : null}
        {patient.primaryCondition ? (
          <p>
            {translate(messages, "patients.condition")}: {patient.primaryCondition}
          </p>
        ) : null}
        {patient.medicalAidName ? (
          <p>
            {translate(messages, "patients.medicalAid")}: {patient.medicalAidName} {patient.medicalAidNumber}
          </p>
        ) : null}
        <PatientHeaderActions
          slug={workspace.slug}
          patient={patient}
          canEdit={can(workspace, "patients.edit")}
          canArchive={can(workspace, "patients.archive")}
          canRestore={can(workspace, "patients.restore")}
        />
      </div>
      <section className="stack">
        <h2 className="heading">{translate(messages, "patient.timeline")}</h2>
        {timeline.length === 0 ? <p className="muted">{translate(messages, "patient.timelineEmpty")}</p> : null}
        <div className="timeline">
          {timeline.map((item, index) => (
            <Link key={`${item.kind}-${index}`} href={item.href} className="timeline-item card-link">
              <span className="muted">{formatDate(item.date, prefs.locale, workspace.timezone)}</span>
              <span>
                <strong>
                  {item.titleKey ? translate(messages, item.titleKey) : item.title}
                  {item.kind === "history" ? ` ${item.title}` : ""}
                </strong>
                <span className="muted"> {statusLabel(messages, item.status)}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
