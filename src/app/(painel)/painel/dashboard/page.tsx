import { redirect } from "next/navigation";
import { Suspense } from "react";
import { DashboardShell } from "@/features/admin/components/DashboardShell";
import { loadDashboardData } from "@/features/admin/data";
import { getAuthenticatedStaffContext } from "@/features/painel/data";
import { getDefaultRouteForRole } from "@/lib/rbac";

interface DashboardPageProps {
  searchParams: Promise<{ period?: string; from?: string; to?: string }>;
}

async function DashboardContent({ searchParams }: DashboardPageProps) {
  const params = await searchParams;
  const data = await loadDashboardData(params);

  if (!data) {
    const staff = await getAuthenticatedStaffContext();
    if (staff) {
      redirect(getDefaultRouteForRole(staff.role, staff.email));
    }
    redirect("/login?next=/painel/dashboard");
  }

  return <DashboardShell data={data} />;
}

export default function PainelDashboardPage({
  searchParams,
}: DashboardPageProps) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-12 w-72 animate-pulse rounded-xl bg-[#111827]" />
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="h-28 animate-pulse rounded-2xl bg-[#111827]" />
            <div className="h-28 animate-pulse rounded-2xl bg-[#111827]" />
            <div className="h-28 animate-pulse rounded-2xl bg-[#111827]" />
          </div>
        </div>
      }
    >
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
