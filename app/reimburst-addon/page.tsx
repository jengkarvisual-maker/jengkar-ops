import { BillingSubmissionStatus, UserRole } from "@prisma/client";
import { redirect } from "next/navigation";

import {
  ALL_BILLING_SUBMISSION_FILTER,
  buildBillingSubmissionExportHref,
  isBillingBrandFilter,
  isBillingSubmissionTypeFilter,
} from "@/lib/billing-submissions";
import { DashboardShell } from "@/components/dashboard-shell";
import { ReimburstAddonPanel } from "@/components/reimburst-addon-panel";
import { requireAuthenticatedUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getRoleLabel, parseDateInput } from "@/lib/utils";
import type { ReimburstAddonPageData } from "@/types/billing-submissions";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type ReimburstAddonPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

function readSingleParam(
  searchParams: Record<string, string | string[] | undefined> | undefined,
  key: string,
) {
  const value = searchParams?.[key];
  return typeof value === "string" ? value.trim() : "";
}

function normalizeDateRange(startDate: string, endDate: string) {
  if (startDate && endDate && startDate > endDate) {
    return {
      startDate: endDate,
      endDate: startDate,
    };
  }

  return { startDate, endDate };
}

export default async function ReimburstAddonPage({ searchParams }: ReimburstAddonPageProps) {
  const user = await requireAuthenticatedUser();

  if (user.role === UserRole.WORKLIST_ADMIN || user.role === UserRole.SALES_PORTAL) {
    redirect("/unauthorized");
  }

  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const currentParams = new URLSearchParams();

  Object.entries(resolvedSearchParams ?? {}).forEach(([key, value]) => {
    if (typeof value === "string" && value.trim()) {
      currentParams.set(key, value.trim());
    }
  });

  const currentPath = currentParams.toString()
    ? `/reimburst-addon?${currentParams.toString()}`
    : "/reimburst-addon";
  const historyRows = await prisma.billingSubmission.findMany({
    where: {
      userId: user.id,
      hiddenFromEmployee: false,
    },
    orderBy: {
      createdAt: "desc",
    },
    take: 12,
    include: {
      canceledBy: {
        select: {
          name: true,
        },
      },
    },
  });

  const data: ReimburstAddonPageData = {
    userId: user.id,
    userName: user.name,
    roleLabel: getRoleLabel(user.role),
    currentPath,
    history: historyRows.map((row) => ({
      id: row.id,
      submissionKey: row.submissionKey,
      billingType: row.billingType,
      transactionDate: row.transactionDate.toISOString(),
      reimbursementAmount: row.reimbursementAmount,
      addonWorkType: row.addonWorkType,
      addonQuantity: row.addonQuantity,
      addonUnitRate: row.addonUnitRate,
      addonTotal: row.addonTotal,
      brand: row.brand,
      description: row.description,
      telegramStatus: row.telegramStatus,
      telegramSentAt: row.telegramSentAt?.toISOString() ?? null,
      status: row.status,
      canceledAt: row.canceledAt?.toISOString() ?? null,
      canceledByName: row.canceledBy?.name ?? null,
      cancellationReason: row.cancellationReason,
      cancellationNote: row.cancellationNote,
      duplicateOfSubmissionId: row.duplicateOfSubmissionId,
      cancellationTelegramStatus: row.cancellationTelegramStatus,
      isPaid: row.isPaid,
      paidAt: row.paidAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    })),
  };

  if (user.role === UserRole.OWNER || user.role === UserRole.ADMIN) {
    const employeeOptions = await prisma.user.findMany({
      where: {
        role: UserRole.KARYAWAN,
      },
      orderBy: {
        name: "asc",
      },
      select: {
        id: true,
        name: true,
      },
    });

    const billingTypeParam = readSingleParam(resolvedSearchParams, "filterType");
    const brandParam = readSingleParam(resolvedSearchParams, "filterBrand");
    const requestedUserId = readSingleParam(resolvedSearchParams, "filterUserId");
    const requestedStatus = readSingleParam(resolvedSearchParams, "filterStatus");
    const requestedStartDate = readSingleParam(resolvedSearchParams, "filterStartDate");
    const requestedEndDate = readSingleParam(resolvedSearchParams, "filterEndDate");
    const normalizedDateRange = normalizeDateRange(requestedStartDate, requestedEndDate);
    const selectedUserId = employeeOptions.some((option) => option.id === requestedUserId)
      ? requestedUserId
      : "";
    const selectedBillingType = isBillingSubmissionTypeFilter(billingTypeParam)
      ? billingTypeParam
      : ALL_BILLING_SUBMISSION_FILTER;
    const selectedBrand = isBillingBrandFilter(brandParam)
      ? brandParam
      : ALL_BILLING_SUBMISSION_FILTER;
    const selectedStatus =
      requestedStatus === "UNPAID" ||
      requestedStatus === "PAID" ||
      requestedStatus === BillingSubmissionStatus.CANCELED
        ? requestedStatus
        : ALL_BILLING_SUBMISSION_FILTER;
    const startDate = parseDateInput(normalizedDateRange.startDate);
    const endDate = parseDateInput(normalizedDateRange.endDate);

    const ownerRows = await prisma.billingSubmission.findMany({
      where: {
        user: {
          role: UserRole.KARYAWAN,
        },
        ...(selectedUserId ? { userId: selectedUserId } : {}),
        ...(selectedBillingType !== ALL_BILLING_SUBMISSION_FILTER
          ? { billingType: selectedBillingType }
          : {}),
        ...(selectedBrand !== ALL_BILLING_SUBMISSION_FILTER ? { brand: selectedBrand } : {}),
        ...(selectedStatus === "UNPAID"
          ? { isPaid: false, status: BillingSubmissionStatus.ACTIVE, hiddenFromOwner: false }
          : selectedStatus === "PAID"
            ? { isPaid: true, status: BillingSubmissionStatus.ACTIVE, hiddenFromOwner: false }
            : selectedStatus === BillingSubmissionStatus.CANCELED
              ? { status: BillingSubmissionStatus.CANCELED }
              : { hiddenFromOwner: false, status: BillingSubmissionStatus.ACTIVE }),
        ...(startDate || endDate
          ? {
              transactionDate: {
                ...(startDate ? { gte: startDate } : {}),
                ...(endDate ? { lte: endDate } : {}),
              },
            }
          : {}),
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
          },
        },
        canceledBy: {
          select: {
            name: true,
          },
        },
      },
      orderBy: [{ transactionDate: "desc" }, { createdAt: "desc" }],
    });

    const ownerFilters = {
      billingType: selectedBillingType,
      userId: selectedUserId,
      brand: selectedBrand,
      status: selectedStatus,
      startDate: normalizedDateRange.startDate,
      endDate: normalizedDateRange.endDate,
    } as const;

    data.employeeOptions = employeeOptions;
    data.ownerFilters = ownerFilters;
    data.ownerExportHref = buildBillingSubmissionExportHref(ownerFilters);
    data.ownerRows = ownerRows.map((row) => ({
      id: row.id,
      submissionKey: row.submissionKey,
      userId: row.user.id,
      userName: row.user.name,
      billingType: row.billingType,
      transactionDate: row.transactionDate.toISOString(),
      reimbursementAmount: row.reimbursementAmount,
      addonWorkType: row.addonWorkType,
      addonQuantity: row.addonQuantity,
      addonUnitRate: row.addonUnitRate,
      addonTotal: row.addonTotal,
      brand: row.brand,
      description: row.description,
      telegramStatus: row.telegramStatus,
      telegramSentAt: row.telegramSentAt?.toISOString() ?? null,
      status: row.status,
      canceledAt: row.canceledAt?.toISOString() ?? null,
      canceledByName: row.canceledBy?.name ?? null,
      cancellationReason: row.cancellationReason,
      cancellationNote: row.cancellationNote,
      duplicateOfSubmissionId: row.duplicateOfSubmissionId,
      cancellationTelegramStatus: row.cancellationTelegramStatus,
      isPaid: row.isPaid,
      paidAt: row.paidAt?.toISOString() ?? null,
      telegramError: row.telegramError,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  return (
    <DashboardShell
      activeNavigationHref="/reimburst-addon"
      auxiliaryLink={null}
      description="Kirim tagihan Reimburst atau Pekerjaan Add On baru secara aman. Nilai uang dihitung ulang di server, lalu notifikasi Telegram dikirim setelah data tersimpan."
      title="Reimburst & Add On"
      user={user}
    >
      <ReimburstAddonPanel data={data} />
    </DashboardShell>
  );
}
