import { workspacePage, can, missing } from "@/lib/page";
import { getPatient } from "@/lib/services/patients";
import { listAssessments, listReassessments } from "@/lib/services/clinical";
import { PatientNav } from "@/components/patient-nav";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";

type Measure = { name: string; value: string; unit: string; side: string; date: string };

export default async function ComparePage({ params }: { params: Promise<{ practiceSlug: string; patientId: string }> }) {
  const { practiceSlug, patientId } = await params;
  const { workspace, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "care.read")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  try {
    await getPatient(workspace, patientId);
  } catch (error) {
    missing(error);
  }
  const assessments = await listAssessments(workspace, patientId);
  const reassessments = await listReassessments(workspace, patientId);
  const groups: { label: string; date: string; measures: Measure[] }[] = [];
  const baseline = assessments[assessments.length - 1];
  if (baseline) {
    const payload = baseline.payload as Record<string, unknown>;
    groups.push({
      label: translate(messages, "reassessment.baseline"),
      date: String(baseline.careDate),
      measures: [
        { name: translate(messages, "assessment.rom"), value: String(payload.rom ?? ""), unit: "", side: "", date: String(baseline.careDate) },
        { name: translate(messages, "assessment.strength"), value: String(payload.strength ?? ""), unit: "", side: "", date: String(baseline.careDate) },
        { name: translate(messages, "assessment.pain"), value: String(payload.pain ?? ""), unit: "", side: "", date: String(baseline.careDate) },
      ].filter((item) => item.value),
    });
  }
  for (const row of [...reassessments].reverse()) {
    const payload = row.payload as { measures?: Measure[] };
    groups.push({
      label: translate(messages, "reassessment.title"),
      date: String(row.careDate),
      measures: Array.isArray(payload.measures) ? payload.measures : [],
    });
  }
  return (
    <>
      <PatientNav workspace={workspace} patientId={patientId} messages={messages} current="compare" />
      <h1 className="page-title">{translate(messages, "reassessment.compareTitle")}</h1>
      <p className="page-lead">{translate(messages, "reassessment.compareLead")}</p>
      {groups.every((group) => group.measures.length === 0) ? <p className="muted">{translate(messages, "reassessment.noComparison")}</p> : null}
      <div className="stack">
        {groups.map((group, index) => (
          <article key={`${group.date}-${index}`} className="card stack">
            <h2 className="subheading">
              {group.label} · {group.date}
            </h2>
            {group.measures.map((measure, measureIndex) => (
              <p key={`${measure.name}-${measureIndex}`}>
                {measure.name}: {measure.value} {measure.unit} {measure.side}
              </p>
            ))}
          </article>
        ))}
      </div>
    </>
  );
}
