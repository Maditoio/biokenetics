import { avatarIndex, initials } from "@/lib/format";
import { statusLabel, type Messages } from "@/lib/i18n";

export function Avatar({ id, name, size = "md" }: { id: string; name: string; size?: "sm" | "md" | "lg" }) {
  return (
    <span className={`avatar avatar-${size} avatar-${avatarIndex(id)}`} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export function StatusPill({ status, messages }: { status: string; messages: Messages }) {
  const tone =
    status === "active" || status === "signed" || status === "attended" || status === "paid" || status === "cleared" || status === "issued" || status === "published"
      ? "success"
      : status === "pending" || status === "draft" || status === "booked" || status === "submitted" || status === "partially_paid" || status === "not_submitted"
        ? "warning"
        : status === "cancelled" || status === "archived" || status === "void" || status === "rejected" || status === "suspended" || status === "did_not_attend" || status === "retired"
          ? "danger"
          : "info";
  return (
    <span className={`pill pill-${tone}`}>
      <span className="pill-dot" />
      {statusLabel(messages, status)}
    </span>
  );
}

export function EmptyState({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="empty-state card">
      <div className="empty-icon" aria-hidden="true" />
      <h2 className="heading">{title}</h2>
      {action}
    </div>
  );
}

export function Restricted({ title, lead }: { title: string; lead: string }) {
  return (
    <div className="card">
      <h1 className="page-title">{title}</h1>
      <p className="page-lead">{lead}</p>
    </div>
  );
}
