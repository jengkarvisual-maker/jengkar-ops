import { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";

import { DashboardPanels } from "@/components/dashboard-panels-interactive";
import { DashboardShell } from "@/components/dashboard-shell";
import { ROLE_COPY } from "@/lib/constants";
import { requireAuthenticatedUser } from "@/lib/auth";
import {
  getAdminDashboardData,
  getEmployeeDashboardData,
  getOwnerDashboardData,
} from "@/lib/dashboard";
import type { OwnerDashboardTab } from "@/types/dashboard";
type EmployeeDashboardTab = "dashboard" | "progress" | "overtime";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type DashboardPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

function readFeedback(searchParams?: Record<string, string | string[] | undefined>) {
  const feedbackType = searchParams?.feedbackType;
  const feedbackMessage = searchParams?.feedbackMessage;

  if (
    typeof feedbackType !== "string" ||
    typeof feedbackMessage !== "string" ||
    (feedbackType !== "success" && feedbackType !== "error")
  ) {
    return null;
  }

  return {
    type: feedbackType,
    message: feedbackMessage,
  } as const;
}

function readSingleParam(
  searchParams: Record<string, string | string[] | undefined> | undefined,
  key: string,
) {
  const value = searchParams?.[key];

  return typeof value === "string" ? value : undefined;
}

function readOwnerDashboardTab(
  searchParams: Record<string, string | string[] | undefined> | undefined,
): OwnerDashboardTab {
  const value = readSingleParam(searchParams, "tab");
  return value === "addon" || value === "kpi" || value === "slip" ? value : "daily";
}

function readEmployeeDashboardTab(
  searchParams: Record<string, string | string[] | undefined> | undefined,
): EmployeeDashboardTab {
  const value = readSingleParam(searchParams, "employeeTab");

  return value === "progress" || value === "overtime" ? value : "dashboard";
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const user = await requireAuthenticatedUser();
  if (user.role === UserRole.SALES_PORTAL) {
    redirect("/sales");
  }
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const feedback = readFeedback(resolvedSearchParams);

  if (user.role === UserRole.OWNER) {
    const activeTab = readOwnerDashboardTab(resolvedSearchParams);
    const trackingDate = readSingleParam(resolvedSearchParams, "trackingDate");
    const data = await getOwnerDashboardData({
      currentUserId: user.id,
      tab: activeTab,
      kpiMonthKey: readSingleParam(resolvedSearchParams, "kpiMonth"),
      slipMonthKey: readSingleParam(resolvedSearchParams, "slipMonth"),
      slipUserId: readSingleParam(resolvedSearchParams, "slipUser"),
      lockedMonthKey: readSingleParam(resolvedSearchParams, "lockedMonth"),
      monitoringMonthKey: readSingleParam(resolvedSearchParams, "trackingMonth"),
      monitoringPeriodPreset: trackingDate ? "custom" : readSingleParam(resolvedSearchParams, "trackingPreset"),
      monitoringStartDate: trackingDate ?? readSingleParam(resolvedSearchParams, "trackingStart"),
      monitoringEndDate: trackingDate ?? readSingleParam(resolvedSearchParams, "trackingEnd"),
      monitoringUserId: readSingleParam(resolvedSearchParams, "trackingUser"),
      simulationAmount: readSingleParam(resolvedSearchParams, "simAmount"),
      simulationEndMonthKey: readSingleParam(resolvedSearchParams, "simEnd"),
      simulationStartMonthKey: readSingleParam(resolvedSearchParams, "simStart"),
    });

    return (
      <DashboardShell
        activeNavigationHref="/dashboard"
        auxiliaryLink={null}
        description={ROLE_COPY.OWNER.description}
        feedback={feedback}
        ownerDashboardTab={activeTab}
        title="Dashboard Owner"
        user={user}
      >
        <DashboardPanels.Owner data={data} />
      </DashboardShell>
    );
  }

  if (user.role === UserRole.ADMIN || user.role === UserRole.WORKLIST_ADMIN) {
    const data = await getAdminDashboardData(user.id, {
      isWorklistAdmin: user.role === UserRole.WORKLIST_ADMIN,
    });

    return (
      <DashboardShell
        activeNavigationHref="/dashboard"
        auxiliaryLink={null}
        description={
          user.role === UserRole.WORKLIST_ADMIN
            ? ROLE_COPY.WORKLIST_ADMIN.description
            : ROLE_COPY.ADMIN.description
        }
        feedback={feedback}
        title={user.role === UserRole.WORKLIST_ADMIN ? "Dashboard Admin Worklist" : "Dashboard Admin"}
        user={user}
      >
        <DashboardPanels.Admin data={data} />
      </DashboardShell>
    );
  }

  const data = await getEmployeeDashboardData(user.id);
  const activeTab = readEmployeeDashboardTab(resolvedSearchParams);

  return (
    <DashboardShell
      activeNavigationHref={
        activeTab === "progress"
          ? "/dashboard?employeeTab=progress"
          : activeTab === "overtime"
            ? "/dashboard?employeeTab=overtime"
            : "/dashboard"
      }
      auxiliaryLink={null}
      description={ROLE_COPY.KARYAWAN.description}
      feedback={feedback}
      title="Dashboard Karyawan"
      user={user}
    >
      <DashboardPanels.Employee activeTab={activeTab} data={data} />
    </DashboardShell>
  );
}
