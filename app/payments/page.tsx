import { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";

import { DashboardShell } from "@/components/dashboard-shell";
import { PaymentCenterPanel } from "@/components/payment-center-panel";
import { ROLE_COPY } from "@/lib/constants";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getPaymentCenterData } from "@/lib/payment-center";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type PaymentsPageProps = {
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

export default async function PaymentsPage({ searchParams }: PaymentsPageProps) {
  const user = await requireAuthenticatedUser();
  const resolvedSearchParams = searchParams ? await searchParams : undefined;

  if (user.role !== UserRole.OWNER && user.role !== UserRole.ADMIN) {
    redirect("/unauthorized");
  }

  const data = await getPaymentCenterData(resolvedSearchParams);

  return (
    <DashboardShell
      activeNavigationHref="/payments"
      auxiliaryLink={null}
      description={
        user.role === UserRole.OWNER ? ROLE_COPY.OWNER.description : ROLE_COPY.ADMIN.description
      }
      feedback={readFeedback(resolvedSearchParams)}
      title="Pusat Pembayaran"
      user={user}
    >
      <PaymentCenterPanel data={data} />
    </DashboardShell>
  );
}
