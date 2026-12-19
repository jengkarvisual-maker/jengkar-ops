import { SalesPortalOpportunityStage } from "@prisma/client";

export function validateSalesStageChange(input: {
  estimatedValue: number;
  finalValue: number | null;
  toStage: SalesPortalOpportunityStage;
}) {
  if (input.toStage === SalesPortalOpportunityStage.QUALIFIED && input.estimatedValue <= 0) {
    return "Lead qualified wajib memiliki estimasi nilai di atas Rp 0.";
  }
  if (input.toStage === SalesPortalOpportunityStage.CLOSING_WON && (!input.finalValue || input.finalValue <= 0)) {
    return "Closing won wajib memiliki nilai final di atas Rp 0.";
  }
  return null;
}

export function safeCostMetric(cost: number, count: number) {
  return count > 0 ? Math.round(cost / count) : null;
}

export function cohortConversionRate(totalLeads: number, wonLeads: number) {
  return totalLeads > 0 ? (wonLeads / totalLeads) * 100 : null;
}
