import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CardapioAdminShell } from "@/features/admin/components/CardapioAdminShell";
import { loadCardapioAdminData } from "@/features/admin/data";
import { getAuthenticatedStaffContext } from "@/features/painel/data";
import { getDefaultRouteForRole } from "@/lib/rbac";

async function CardapioAdminContent() {
  const data = await loadCardapioAdminData();
  if (!data) {
    const staff = await getAuthenticatedStaffContext();
    if (staff) {
      redirect(getDefaultRouteForRole(staff.role, staff.email));
    }
    redirect("/login?next=/painel/admin/cardapio");
  }
  return <CardapioAdminShell initialData={data} />;
}

export default function PainelAdminCardapioPage() {
  return (
    <Suspense
      fallback={<div className="h-64 animate-pulse rounded-2xl bg-[#111827]" />}
    >
      <CardapioAdminContent />
    </Suspense>
  );
}
