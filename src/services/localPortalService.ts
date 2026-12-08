import {
  calculateMonthlyEmi,
  estimateAnnualPremium,
  FIELD_LIMITS,
  formatNextMonthDueDate,
  formatNextYearRenewalDate,
  generateCode,
} from '../lib/financeMath';
import type {
  ApplicantDossier,
  ClientWallet,
  CoverageCategory,
  CustomerProfile,
  EmploymentType,
  Inquiry,
  InquiryStatus,
  InsurancePolicy,
  LoanApplication,
  LoanStatus,
  LoanType,
  PaymentMethod,
  PortalUser,
  ProductInterest,
  Repayment,
  WalletStatus,
  WalletTransaction,
} from '../types/finance';

export const ADMIN_EMAIL = 'keosathya79@gmail.com';

const KEY_USER = 'bf_local_user_v1';
const KEY_PROFILE = 'bf_local_profile_v1';
const KEY_ALL_PROFILES = 'bf_local_all_profiles_v1';
const KEY_LOANS = 'bf_local_loans_v1';
const KEY_POLICIES = 'bf_local_policies_v1';
const KEY_REPAYMENTS = 'bf_local_repayments_v1';
const KEY_DOSSIER = 'bf_local_dossier_v1';
const KEY_ALL_DOSSIERS = 'bf_local_all_dossiers_v1';
const KEY_WALLETS = 'bf_local_wallets_v1';
const KEY_WALLET_TXS = 'bf_local_wallet_txs_v1';
const KEY_INQUIRIES = 'bf_local_inquiries_v1';
const KEY_ADMIN_STAFF_SESSION = 'bf_admin_staff_session_v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues
  }
}

export function isAdminStaffSession(): boolean {
  return readJson<boolean>(KEY_ADMIN_STAFF_SESSION, false);
}

export function setAdminStaffSession(active: boolean): void {
  writeJson(KEY_ADMIN_STAFF_SESSION, active);
}

export function getLocalSessionUser(): PortalUser | null {
  return readJson<PortalUser | null>(KEY_USER, null);
}

export function createOrUpdateLocalSessionUser(input: {
  fullName: string;
  email: string;
  phone?: string;
}): PortalUser {
  const existing = getLocalSessionUser();
  const normalizedEmail = input.email.trim().toLowerCase();
  const matchingExisting = getAllLocalProfiles().find(
    (p) => p.email.trim().toLowerCase() === normalizedEmail
  );

  const uid =
    matchingExisting?.uid ||
    existing?.uid ||
    `LOCAL-${Math.floor(100000 + Math.random() * 900000)}`;

  const user: PortalUser = {
    uid,
    displayName: input.fullName.trim().slice(0, FIELD_LIMITS.FULL_NAME_MAX),
    email: input.email.trim().slice(0, 160),
    isLocalSession: true,
  };
  writeJson(KEY_USER, user);

  if (!matchingExisting && !getLocalProfile()) {
    const profile: CustomerProfile = {
      uid: user.uid,
      fullName: user.displayName || 'Customer',
      email: user.email || '',
      phone: (input.phone || '').trim().slice(0, FIELD_LIMITS.PHONE_MAX),
      city: '',
      employmentType: 'Salaried',
      monthlyIncome: 50000,
      panMasked: '',
      kycStatus: 'Pending',
    };
    writeJson(KEY_PROFILE, profile);
    syncProfileToAllProfiles(profile);
  } else if (matchingExisting) {
    writeJson(KEY_PROFILE, matchingExisting);
  }

  return user;
}

export function clearLocalSession(): void {
  try {
    localStorage.removeItem(KEY_USER);
  } catch {
    // Ignore
  }
}

export function getAllLocalProfiles(): CustomerProfile[] {
  const list = readJson<CustomerProfile[]>(KEY_ALL_PROFILES, []);
  const single = readJson<CustomerProfile | null>(KEY_PROFILE, null);
  if (single && !list.some((p) => p.uid === single.uid)) {
    return [single, ...list];
  }
  return list;
}

function syncProfileToAllProfiles(profile: CustomerProfile): void {
  const list = getAllLocalProfiles();
  const exists = list.some((p) => p.uid === profile.uid);
  const next = exists
    ? list.map((p) => (p.uid === profile.uid ? profile : p))
    : [profile, ...list];
  writeJson(KEY_ALL_PROFILES, next);
}

export function getLocalProfile(uid?: string): CustomerProfile | null {
  if (uid) {
    const found = getAllLocalProfiles().find((p) => p.uid === uid);
    if (found) return found;
  }
  return readJson<CustomerProfile | null>(KEY_PROFILE, null);
}

export function upsertLocalProfile(
  input: {
    fullName: string;
    email: string;
    phone: string;
    city: string;
    employmentType: EmploymentType;
    monthlyIncome: number;
    panMasked: string;
    kycStatus: 'Pending' | 'Verified';
  },
  targetUid?: string
): CustomerProfile {
  const user =
    targetUid
      ? { uid: targetUid }
      : getLocalSessionUser() ||
        createOrUpdateLocalSessionUser({
          fullName: input.fullName,
          email: input.email,
          phone: input.phone,
        });

  const profile: CustomerProfile = {
    uid: user.uid,
    fullName: input.fullName.trim().slice(0, FIELD_LIMITS.FULL_NAME_MAX),
    email: input.email.trim().slice(0, 160),
    phone: input.phone.trim().slice(0, FIELD_LIMITS.PHONE_MAX),
    city: input.city.trim().slice(0, FIELD_LIMITS.CITY_MAX),
    employmentType: input.employmentType,
    monthlyIncome: Math.max(
      0,
      Math.min(100000000, Math.round(input.monthlyIncome))
    ),
    panMasked: input.panMasked
      .trim()
      .toUpperCase()
      .slice(0, FIELD_LIMITS.PAN_MAX),
    kycStatus: input.kycStatus,
  };

  syncProfileToAllProfiles(profile);
  const activeUser = getLocalSessionUser();
  if (!targetUid || activeUser?.uid === targetUid) {
    writeJson(KEY_PROFILE, profile);
  }
  return profile;
}

export function getLocalLoans(uid?: string): LoanApplication[] {
  const all = readJson<LoanApplication[]>(KEY_LOANS, []);
  if (!uid) return all;
  return all.filter((l) => l.userId === uid);
}

export function createLocalLoan(input: {
  loanType: LoanType;
  purpose: string;
  principalAmount: number;
  interestRateAnnual: number;
  tenureMonths: number;
  userId?: string;
}): LoanApplication {
  const user = getLocalSessionUser();
  const uid = input.userId || user?.uid || 'LOCAL-USER';

  const principalAmount = Math.max(
    FIELD_LIMITS.LOAN_MIN,
    Math.min(FIELD_LIMITS.LOAN_MAX, Math.round(input.principalAmount))
  );
  const interestRateAnnual = Math.max(
    FIELD_LIMITS.RATE_MIN,
    Math.min(FIELD_LIMITS.RATE_MAX, Number(input.interestRateAnnual.toFixed(2)))
  );
  const tenureMonths = Math.max(
    FIELD_LIMITS.TENURE_MIN,
    Math.min(FIELD_LIMITS.TENURE_MAX, Math.round(input.tenureMonths))
  );
  const monthlyEmi = calculateMonthlyEmi(
    principalAmount,
    interestRateAnnual,
    tenureMonths
  );

  const loan: LoanApplication = {
    id: generateCode('LN'),
    userId: uid,
    applicationNumber: generateCode('BF-LN'),
    loanType: input.loanType,
    purpose: (input.purpose || input.loanType)
      .trim()
      .slice(0, FIELD_LIMITS.PURPOSE_MAX),
    principalAmount,
    interestRateAnnual,
    tenureMonths,
    monthlyEmi,
    outstandingBalance: principalAmount,
    paidInstallments: 0,
    status: 'Under Review',
    nextDueDate: formatNextMonthDueDate(1),
  };

  const loans = [loan, ...getLocalLoans()];
  writeJson(KEY_LOANS, loans);
  return loan;
}

export function updateLocalLoanAdmin(
  loanId: string,
  updates: {
    loanType: LoanType;
    purpose: string;
    principalAmount: number;
    interestRateAnnual: number;
    tenureMonths: number;
    monthlyEmi: number;
    outstandingBalance: number;
    paidInstallments: number;
    status: LoanStatus;
    nextDueDate: string;
  }
): void {
  const updated = getLocalLoans().map((loan) => {
    if (loan.id !== loanId) return loan;
    return {
      ...loan,
      ...updates,
      purpose: updates.purpose.trim().slice(0, FIELD_LIMITS.PURPOSE_MAX),
    };
  });
  writeJson(KEY_LOANS, updated);
}

export function deleteLocalLoanAdmin(loanId: string): void {
  const remaining = getLocalLoans().filter((l) => l.id !== loanId);
  writeJson(KEY_LOANS, remaining);
}

export function getLocalPolicies(uid?: string): InsurancePolicy[] {
  const all = readJson<InsurancePolicy[]>(KEY_POLICIES, []);
  if (!uid) return all;
  return all.filter((p) => p.userId === uid);
}

export function createLocalPolicy(input: {
  planName: string;
  coverageCategory: CoverageCategory;
  sumInsured: number;
  nomineeName: string;
  userId?: string;
}): InsurancePolicy {
  const user = getLocalSessionUser();
  const uid = input.userId || user?.uid || 'LOCAL-USER';

  const sumInsured = Math.max(
    FIELD_LIMITS.SUM_INSURED_MIN,
    Math.min(FIELD_LIMITS.SUM_INSURED_MAX, Math.round(input.sumInsured))
  );
  const annualPremium = estimateAnnualPremium(input.coverageCategory, sumInsured);

  const policy: InsurancePolicy = {
    id: generateCode('POL'),
    userId: uid,
    policyNumber: generateCode('BF-POL'),
    planName: input.planName.trim().slice(0, 120),
    coverageCategory: input.coverageCategory,
    sumInsured,
    annualPremium,
    nomineeName: input.nomineeName.trim().slice(0, FIELD_LIMITS.NOMINEE_MAX),
    status: 'Active',
    renewalDate: formatNextYearRenewalDate(),
  };

  const policies = [policy, ...getLocalPolicies()];
  writeJson(KEY_POLICIES, policies);
  return policy;
}

export function updateLocalPolicy(
  policyId: string,
  updates: {
    planName?: string;
    coverageCategory?: CoverageCategory;
    sumInsured?: number;
    annualPremium?: number;
    nomineeName?: string;
    status?: 'Pending' | 'Active' | 'Cancelled';
    renewalDate?: string;
  }
): void {
  const policies = getLocalPolicies().map((p) => {
    if (p.id !== policyId) return p;
    return {
      ...p,
      ...(updates.planName !== undefined ? { planName: updates.planName.trim() } : {}),
      ...(updates.coverageCategory !== undefined
        ? { coverageCategory: updates.coverageCategory }
        : {}),
      ...(updates.sumInsured !== undefined ? { sumInsured: updates.sumInsured } : {}),
      ...(updates.annualPremium !== undefined
        ? { annualPremium: updates.annualPremium }
        : {}),
      ...(updates.nomineeName !== undefined
        ? {
            nomineeName: updates.nomineeName
              .trim()
              .slice(0, FIELD_LIMITS.NOMINEE_MAX),
          }
        : {}),
      ...(updates.status !== undefined ? { status: updates.status } : {}),
      ...(updates.renewalDate !== undefined
        ? { renewalDate: updates.renewalDate }
        : {}),
    };
  });
  writeJson(KEY_POLICIES, policies);
}

export function deleteLocalPolicyAdmin(policyId: string): void {
  const remaining = getLocalPolicies().filter((p) => p.id !== policyId);
  writeJson(KEY_POLICIES, remaining);
}

export function getLocalRepayments(uid?: string): Repayment[] {
  const all = readJson<Repayment[]>(KEY_REPAYMENTS, []);
  if (!uid) return all;
  return all.filter((r) => r.userId === uid);
}

export function payLocalInstallment(
  loan: LoanApplication,
  paymentMethod: PaymentMethod
): string {
  const user = getLocalSessionUser();
  const uid = loan.userId || user?.uid || 'LOCAL-USER';

  const installmentAmount = Math.min(loan.monthlyEmi, loan.outstandingBalance);
  const nextPaidCount = Math.min(loan.tenureMonths, loan.paidInstallments + 1);
  const monthlyRate = loan.interestRateAnnual / 12 / 100;
  const interestPart = Math.round(loan.outstandingBalance * monthlyRate);
  const principalReduction = Math.max(
    installmentAmount - interestPart,
    Math.round(loan.principalAmount / loan.tenureMonths)
  );
  const nextBalance =
    nextPaidCount >= loan.tenureMonths
      ? 0
      : Math.max(0, loan.outstandingBalance - principalReduction);
  const nextStatus = nextBalance === 0 ? 'Closed' : 'Active';
  const referenceCode = generateCode('BF-PAY');

  const repayment: Repayment = {
    id: generateCode('PAY'),
    userId: uid,
    loanId: loan.id,
    applicationNumber: loan.applicationNumber,
    amountPaid: Math.max(1, installmentAmount),
    paymentMethod,
    referenceCode,
    status: 'Completed',
  };

  writeJson(KEY_REPAYMENTS, [repayment, ...getLocalRepayments()]);

  const updatedLoans = getLocalLoans().map((l) => {
    if (l.id !== loan.id) return l;
    return {
      ...l,
      outstandingBalance: nextBalance,
      paidInstallments: nextPaidCount,
      status: nextStatus as LoanApplication['status'],
      nextDueDate:
        nextStatus === 'Closed'
          ? 'Paid in Full'
          : formatNextMonthDueDate(nextPaidCount + 1),
    };
  });
  writeJson(KEY_LOANS, updatedLoans);

  return referenceCode;
}

// ==================== DOSSIERS ====================

export function getAllLocalDossiers(): ApplicantDossier[] {
  const list = readJson<ApplicantDossier[]>(KEY_ALL_DOSSIERS, []);
  const single = readJson<ApplicantDossier | null>(KEY_DOSSIER, null);
  if (single && !list.some((d) => d.userId === single.userId && d.clientCode === single.clientCode)) {
    return [single, ...list];
  }
  return list;
}

export function getLocalApplicantDossier(uid?: string): ApplicantDossier | null {
  if (uid) {
    const match = getAllLocalDossiers().find((d) => d.userId === uid);
    if (match) return match;
  }
  return readJson<ApplicantDossier | null>(KEY_DOSSIER, null);
}

export function saveLocalApplicantDossier(dossier: ApplicantDossier): void {
  const user = getLocalSessionUser();
  const uid = dossier.userId || user?.uid || 'LOCAL-USER';
  const normalized: ApplicantDossier = { ...dossier, userId: uid };
  writeJson(KEY_DOSSIER, normalized);

  const list = getAllLocalDossiers();
  const idx = list.findIndex(
    (d) => d.userId === uid || (d.email && d.email.toLowerCase() === normalized.email.toLowerCase())
  );
  if (idx >= 0) {
    list[idx] = normalized;
    writeJson(KEY_ALL_DOSSIERS, list);
  } else {
    writeJson(KEY_ALL_DOSSIERS, [normalized, ...list]);
  }
}

// ==================== LOCAL WALLETS & OTP WITHDRAWAL ====================

export function getAllLocalWallets(): ClientWallet[] {
  return readJson<ClientWallet[]>(KEY_WALLETS, []);
}

export function getLocalWallet(uid: string): ClientWallet {
  const existing = getAllLocalWallets().find((w) => w.userId === uid);
  if (existing) return existing;

  const dossier = getLocalApplicantDossier(uid);
  const created: ClientWallet = {
    userId: uid,
    balance: 0,
    totalCredited: 0,
    totalWithdrawn: 0,
    withdrawalOtp: '',
    otpRequired: true,
    bankName: dossier?.bankName || '',
    bankAccountMasked: dossier?.bankAccountMasked || '',
    bankIfsc: dossier?.bankIfsc || '',
    status: 'Active',
  };
  writeJson(KEY_WALLETS, [created, ...getAllLocalWallets()]);
  return created;
}

export function getAllLocalWalletTransactions(): WalletTransaction[] {
  return readJson<WalletTransaction[]>(KEY_WALLET_TXS, []);
}

export function getLocalWalletTransactions(uid: string): WalletTransaction[] {
  return getAllLocalWalletTransactions().filter((tx) => tx.userId === uid);
}

export function upsertLocalWalletAdmin(
  userId: string,
  input: {
    addAmount?: number;
    exactBalance?: number;
    withdrawalOtp?: string;
    otpRequired?: boolean;
    bankName?: string;
    bankAccountMasked?: string;
    bankIfsc?: string;
    status?: WalletStatus;
    note?: string;
  }
): ClientWallet {
  const existing = getLocalWallet(userId);
  const prevBalance = existing.balance;
  const addAmt = Math.max(0, Math.round(input.addAmount || 0));
  const nextBalance =
    input.exactBalance !== undefined
      ? Math.max(0, Math.min(100000000, Math.round(input.exactBalance)))
      : Math.max(0, Math.min(100000000, prevBalance + addAmt));
  const delta = nextBalance - prevBalance;

  const nextWallet: ClientWallet = {
    ...existing,
    balance: nextBalance,
    totalCredited: existing.totalCredited + (delta > 0 ? delta : 0),
    withdrawalOtp: (input.withdrawalOtp ?? existing.withdrawalOtp).trim().slice(0, 12),
    otpRequired: input.otpRequired ?? existing.otpRequired,
    bankName: (input.bankName ?? existing.bankName).trim().slice(0, 120),
    bankAccountMasked: (input.bankAccountMasked ?? existing.bankAccountMasked)
      .trim()
      .slice(0, 40),
    bankIfsc: (input.bankIfsc ?? existing.bankIfsc).trim().toUpperCase().slice(0, 20),
    status: input.status ?? existing.status,
  };

  const wallets = getAllLocalWallets();
  const hasWallet = wallets.some((w) => w.userId === userId);
  writeJson(
    KEY_WALLETS,
    hasWallet
      ? wallets.map((w) => (w.userId === userId ? nextWallet : w))
      : [nextWallet, ...wallets]
  );

  if (delta > 0) {
    const tx: WalletTransaction = {
      id: generateCode('WTX'),
      userId,
      txReference: generateCode('BF-CR'),
      type: 'Credit',
      amount: delta,
      note: (input.note || 'Wallet credit added by Bread Finance Admin').slice(0, 240),
      bankAccountMasked: nextWallet.bankAccountMasked || 'Clearing Wallet',
      otpUsed: '',
      status: 'Completed',
      createdAtIso: new Date().toISOString(),
    };
    writeJson(KEY_WALLET_TXS, [tx, ...getAllLocalWalletTransactions()]);
  }

  return nextWallet;
}

export function withdrawFromLocalWallet(input: {
  userId: string;
  amount: number;
  otpEntered: string;
}): string {
  const wallet = getLocalWallet(input.userId);
  if (wallet.status !== 'Active') {
    throw new Error(`Your wallet is currently on ${wallet.status}. Contact support.`);
  }
  const amount = Math.round(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Enter a valid withdrawal amount.');
  }
  if (amount > wallet.balance) {
    throw new Error('Requested amount exceeds your available wallet balance.');
  }

  const enteredOtp = input.otpEntered.trim();
  if (wallet.otpRequired) {
    if (!wallet.withdrawalOtp) {
      throw new Error(
        'Withdrawal OTP has not been issued by Admin yet. Please request your OTP from Bread Finance Admin.'
      );
    }
    if (enteredOtp !== wallet.withdrawalOtp) {
      throw new Error(
        'Invalid Withdrawal OTP. Please check with Bread Finance Admin and try again.'
      );
    }
  }

  const nextWallet: ClientWallet = {
    ...wallet,
    balance: wallet.balance - amount,
    totalWithdrawn: wallet.totalWithdrawn + amount,
  };
  writeJson(
    KEY_WALLETS,
    getAllLocalWallets().map((w) => (w.userId === input.userId ? nextWallet : w))
  );

  const txReference = generateCode('BF-WDR');
  const tx: WalletTransaction = {
    id: generateCode('WTX'),
    userId: input.userId,
    txReference,
    type: 'Withdrawal',
    amount,
    note: `Bank Withdrawal to ${wallet.bankName || 'Verified Bank Account'}`,
    bankAccountMasked: wallet.bankAccountMasked || 'Verified Account',
    otpUsed: enteredOtp,
    status: 'Completed',
    createdAtIso: new Date().toISOString(),
  };
  writeJson(KEY_WALLET_TXS, [tx, ...getAllLocalWalletTransactions()]);
  return txReference;
}

// ==================== LOCAL INQUIRIES ====================

export function getAllLocalInquiries(): Inquiry[] {
  return readJson<Inquiry[]>(KEY_INQUIRIES, []);
}

export function createLocalInquiry(input: {
  fullName: string;
  phone: string;
  productInterest: ProductInterest;
  message: string;
}): Inquiry {
  const user = getLocalSessionUser();
  const inquiry: Inquiry = {
    id: generateCode('INQ'),
    userId: user?.uid || 'GUEST',
    fullName: input.fullName.trim().slice(0, FIELD_LIMITS.FULL_NAME_MAX),
    phone: input.phone.trim().slice(0, FIELD_LIMITS.PHONE_MAX),
    productInterest: input.productInterest,
    message: input.message.trim().slice(0, FIELD_LIMITS.MESSAGE_MAX),
    status: 'Pending',
  };
  writeJson(KEY_INQUIRIES, [inquiry, ...getAllLocalInquiries()]);
  return inquiry;
}

export function updateLocalInquiryStatus(
  inquiryId: string,
  status: InquiryStatus
): void {
  const updated = getAllLocalInquiries().map((inq) =>
    inq.id === inquiryId ? { ...inq, status } : inq
  );
  writeJson(KEY_INQUIRIES, updated);
}

export function deleteLocalInquiry(inquiryId: string): void {
  writeJson(
    KEY_INQUIRIES,
    getAllLocalInquiries().filter((inq) => inq.id !== inquiryId)
  );
}
