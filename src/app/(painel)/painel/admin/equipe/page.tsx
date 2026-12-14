import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EquipePlanosShell } from "@/features/admin/components/EquipePlanosShell";
import { loadEquipePlanosData } from "@/features/admin/data";
import { getAuthenticatedStaffContext } from "@/features/painel/data";
import { getDefaultRouteForRole } from "@/lib/rbac";

async function EquipePlanosContent() {
  const data = await loadEquipePlanosData();
  if (!data) {
    const staff = await getAuthenticatedStaffContext();
    if (staff) {
      redirect(getDefaultRouteForRole(staff.role, staff.email));
    }
    redirect("/login?next=/painel/admin/equipe");
  }
  return <EquipePlanosShell initialData={data} />;
}

export default function PainelAdminEquipePage() {
  return (
    <Suspense
      fallback={<div className="h-64 animate-pulse rounded-2xl bg-[#111827]" />}
    >
      <EquipePlanosContent />
    </Suspense>
  );
}
