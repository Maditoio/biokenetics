"use client";

import { saveRoleAction } from "@/app/actions";
import { ActionForm } from "./action-form";
import { useT } from "./messages";
import { PERMISSIONS } from "@/lib/permissions";

export function RoleEditor({
  slug,
  roleId,
  grants,
  locked,
}: {
  slug: string;
  roleId: string;
  grants: string[];
  locked: boolean;
}) {
  const t = useT();
  if (locked) return <p>{t("roles.ownerLocked")}</p>;
  return (
    <div className="card">
      <ActionForm action={(form) => saveRoleAction(slug, roleId, form)} submitLabel={t("roles.save")}>
        <div className="permission-grid">
          {PERMISSIONS.map((permission) => (
            <label key={permission} className="permission-row">
              <span>{t(`permissions.${permission}`)}</span>
              <input className="check" type="checkbox" name="grant" value={permission} defaultChecked={grants.includes(permission)} />
            </label>
          ))}
        </div>
      </ActionForm>
    </div>
  );
}
