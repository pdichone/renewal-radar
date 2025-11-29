/**
 * Commission Calculator for Health Brokers
 *
 * Medicare Advantage typical commission:
 * - New enrollment: $600-800/year (we use $650 average)
 * - Renewal: $300-400/year (we use $350 average)
 *
 * ACA typical commission:
 * - 3-5% of annual premium (we use 4% average)
 */

export interface CommissionInput {
  commission_amount?: number | null;  // Custom amount set by broker
  plan_category?: string | null;       // "ACA" or "Medicare"
  current_premium?: number | null;     // Monthly premium for ACA calculation
  is_new_enrollment?: boolean;         // For MA commission tier
}

// Default commission amounts
export const MA_NEW_ENROLLMENT_COMMISSION = 650;
export const MA_RENEWAL_COMMISSION = 350;
export const ACA_COMMISSION_RATE = 0.04; // 4% of annual premium

/**
 * Get commission amount for a client
 * Uses custom amount if set, otherwise calculates default
 */
export function getCommission(client: CommissionInput): number {
  // If broker set a custom amount, use it
  if (client.commission_amount != null && client.commission_amount > 0) {
    return client.commission_amount;
  }

  // Otherwise calculate default estimate
  return calculateDefaultCommission(client);
}

/**
 * Calculate default commission based on plan type
 */
export function calculateDefaultCommission(client: CommissionInput): number {
  const isNew = client.is_new_enrollment ?? true;

  if (client.plan_category === "Medicare") {
    return isNew ? MA_NEW_ENROLLMENT_COMMISSION : MA_RENEWAL_COMMISSION;
  } else if (client.plan_category === "ACA") {
    // ACA: ~4% of annual premium
    const monthlyPremium = client.current_premium || 0;
    return Math.round(monthlyPremium * 12 * ACA_COMMISSION_RATE);
  }

  // Default to MA new enrollment if unknown
  return isNew ? MA_NEW_ENROLLMENT_COMMISSION : MA_RENEWAL_COMMISSION;
}

/**
 * Format commission as currency string
 */
export function formatCommission(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Get commission label (describes the type)
 */
export function getCommissionLabel(client: CommissionInput): string {
  if (client.commission_amount != null && client.commission_amount > 0) {
    return "Custom";
  }

  const isNew = client.is_new_enrollment ?? true;

  if (client.plan_category === "Medicare") {
    return isNew ? "MA New" : "MA Renewal";
  } else if (client.plan_category === "ACA") {
    return "ACA (4%)";
  }

  return isNew ? "Est. New" : "Est. Renewal";
}

/**
 * Calculate total commission for a list of clients
 */
export function calculateTotalCommission(clients: CommissionInput[]): number {
  return clients.reduce((total, client) => total + getCommission(client), 0);
}
