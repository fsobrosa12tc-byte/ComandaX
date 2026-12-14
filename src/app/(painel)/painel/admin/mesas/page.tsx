import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MesasAdminShell } from "@/features/admin/components/MesasAdminShell";
import { loadMesasAdminData } from "@/features/admin/data";
import { getAuthenticatedStaffContext } from "@/features/painel/data";
import { getDefaultRouteForRole } from "@/lib/rbac";

async function MesasAdminContent() {
  const data = await loadMesasAdminData();
  if (!data) {
    const staff = await getAuthenticatedStaffContext();
    if (staff) {
      redirect(getDefaultRouteForRole(staff.role, staff.email));
    }
    redirect("/login?next=/painel/admin/mesas");
  }
  return <MesasAdminShell initialData={data} />;
}

export default function PainelAdminMesasPage() {
  return (
    <Suspense
      fallback={<div className="h-64 animate-pulse rounded-2xl bg-[#111827]" />}
    >
      <MesasAdminContent />
    </Suspense>
  );
}
