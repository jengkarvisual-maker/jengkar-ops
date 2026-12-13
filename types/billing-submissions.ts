import type {
  AddonWorkType,
  BillingBrand,
  BillingSubmissionStatus,
  BillingSubmissionType,
  CancellationReason,
  TelegramDeliveryStatus,
} from "@prisma/client";

export type BillingSubmissionHistoryItem = {
  id: string;
  submissionKey: string;
  billingType: BillingSubmissionType;
  transactionDate: string;
  reimbursementAmount: number | null;
  addonWorkType: AddonWorkType | null;
  addonQuantity: number | null;
  addonUnitRate: number | null;
  addonTotal: number | null;
  brand: BillingBrand;
  description: string;
  telegramStatus: TelegramDeliveryStatus;
  telegramSentAt: string | null;
  status: BillingSubmissionStatus;
  canceledAt: string | null;
  canceledByName: string | null;
  cancellationReason: CancellationReason | null;
  cancellationNote: string | null;
  duplicateOfSubmissionId: string | null;
  cancellationTelegramStatus: TelegramDeliveryStatus | null;
  isPaid: boolean;
  paidAt: string | null;
  createdAt: string;
};

export type BillingSubmissionEmployeeOption = {
  id: string;
  name: string;
};

export type BillingSubmissionOwnerItem = BillingSubmissionHistoryItem & {
  userId: string;
  userName: string;
  telegramError: string | null;
};

export type BillingSubmissionOwnerFilters = {
  billingType: BillingSubmissionType | "ALL";
  userId: string;
  brand: BillingBrand | "ALL";
  status: "ALL" | "UNPAID" | "PAID" | "CANCELED";
  startDate: string;
  endDate: string;
};

export type ReimburstAddonPageData = {
  userId: string;
  userName: string;
  roleLabel: string;
  currentPath: string;
  history: BillingSubmissionHistoryItem[];
  ownerRows?: BillingSubmissionOwnerItem[];
  ownerFilters?: BillingSubmissionOwnerFilters;
  employeeOptions?: BillingSubmissionEmployeeOption[];
  ownerExportHref?: string;
};
