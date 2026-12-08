export const FIELD_LIMITS = {
  FULL_NAME_MIN: 2,
  FULL_NAME_MAX: 120,
  PHONE_MIN: 7,
  PHONE_MAX: 20,
  CITY_MIN: 2,
  CITY_MAX: 80,
  PAN_MIN: 4,
  PAN_MAX: 12,
  PURPOSE_MIN: 2,
  PURPOSE_MAX: 120,
  NOMINEE_MIN: 2,
  NOMINEE_MAX: 100,
  MESSAGE_MIN: 4,
  MESSAGE_MAX: 500,
  LOAN_MIN: 10000,
  LOAN_MAX: 10000000,
  RATE_MIN: 5,
  RATE_MAX: 36,
  TENURE_MIN: 3,
  TENURE_MAX: 84,
  SUM_INSURED_MIN: 50000,
  SUM_INSURED_MAX: 50000000,
} as const;

export function formatINR(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function formatCompactINR(amount: number): string {
  if (amount >= 10000000) {
    return `₹${(amount / 10000000).toFixed(2).replace(/\.00$/, '')} Cr`;
  }
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(2).replace(/\.00$/, '')} L`;
  }
  return formatINR(amount);
}

export function calculateMonthlyEmi(
  principal: number,
  annualRatePercent: number,
  tenureMonths: number
): number {
  const safePrincipal = Math.max(1, principal);
  const safeMonths = Math.max(1, Math.round(tenureMonths));
  const monthlyRate = annualRatePercent / 12 / 100;
  if (monthlyRate <= 0) {
    return Math.round(safePrincipal / safeMonths);
  }
  const factor = Math.pow(1 + monthlyRate, safeMonths);
  const emi = (safePrincipal * monthlyRate * factor) / (factor - 1);
  return Math.round(emi);
}

export interface AmortizationYearRow {
  year: number;
  principalPaid: number;
  interestPaid: number;
  endingBalance: number;
}

export function buildYearlyAmortization(
  principal: number,
  annualRatePercent: number,
  tenureMonths: number
): AmortizationYearRow[] {
  const monthlyRate = annualRatePercent / 12 / 100;
  const emi = calculateMonthlyEmi(principal, annualRatePercent, tenureMonths);
  let balance = principal;
  const rows: AmortizationYearRow[] = [];

  let yearPrincipal = 0;
  let yearInterest = 0;

  for (let month = 1; month <= tenureMonths; month++) {
    const interest = balance * monthlyRate;
    const principalComponent = Math.min(balance, Math.max(0, emi - interest));
    balance = Math.max(0, balance - principalComponent);
    yearInterest += interest;
    yearPrincipal += principalComponent;

    if (month % 12 === 0 || month === tenureMonths) {
      rows.push({
        year: Math.ceil(month / 12),
        principalPaid: Math.round(yearPrincipal),
        interestPaid: Math.round(yearInterest),
        endingBalance: Math.round(balance),
      });
      yearPrincipal = 0;
      yearInterest = 0;
    }
  }

  return rows;
}

export function estimateAnnualPremium(
  category: 'Term Life' | 'Health Guard' | 'Loan Shield' | 'Business Asset',
  sumInsured: number
): number {
  const ratePerThousand: Record<typeof category, number> = {
    'Term Life': 1.35,
    'Health Guard': 14.5,
    'Loan Shield': 2.8,
    'Business Asset': 4.2,
  };
  const estimated = Math.round((sumInsured / 1000) * ratePerThousand[category]);
  return Math.max(1200, Math.min(450000, estimated));
}

export function formatNextMonthDueDate(monthsAhead = 1): string {
  const d = new Date();
  d.setMonth(d.getMonth() + monthsAhead);
  d.setDate(5);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatNextYearRenewalDate(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function generateCode(prefix: string): string {
  const randomDigits = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}-${randomDigits}`;
}
