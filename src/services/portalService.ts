import { auth } from '../lib/firebase';
import {
  adminDeleteInquiryFirestore,
  adminDeleteLoanFirestore,
  adminDeletePolicyFirestore,
  adminUpdateInquiryStatusFirestore,
  adminUpdateLoanFirestore,
  adminUpdatePolicyFirestore,
  adminUpsertWalletFirestore,
  createInsurancePolicy as fbCreatePolicy,
  createLoanApplication as fbCreateLoan,
  ensureUserWalletExists,
  fetchAllCustomersAdmin,
  fetchAllDossiersAdmin,
  fetchAllInquiriesAdmin,
  fetchAllLoansAdmin,
  fetchAllPoliciesAdmin,
  fetchAllRepaymentsAdmin,
  fetchAllWalletsAdmin,
  fetchAllWalletTransactionsAdmin,
  fetchApplicantDossier as fbFetchDossier,
  fetchCustomerProfile as fbFetchProfile,
  fetchUserLoans as fbFetchLoans,
  fetchUserPolicies as fbFetchPolicies,
  fetchUserRepayments as fbFetchRepayments,
  fetchUserWallet,
  fetchUserWalletTransactions,
  payLoanInstallment as fbPayInstallment,
  submitAuthenticatedInquiry,
  updatePolicyDetails as fbUpdatePolicy,
  upsertApplicantDossierFirestore,
  upsertCustomerProfile as fbUpsertProfile,
  withdrawFromFirestoreWallet,
} from './firestoreService';
import {
  ADMIN_EMAIL,
  createLocalInquiry,
  createLocalLoan,
  createLocalPolicy,
  createOrUpdateLocalSessionUser,
  deleteLocalInquiry,
  deleteLocalLoanAdmin,
  deleteLocalPolicyAdmin,
  getAllLocalDossiers,
  getAllLocalInquiries,
  getAllLocalProfiles,
  getAllLocalWallets,
  getAllLocalWalletTransactions,
  getLocalApplicantDossier,
  getLocalLoans,
  getLocalPolicies,
  getLocalProfile,
  getLocalRepayments,
  getLocalWallet,
  getLocalWalletTransactions,
  payLocalInstallment,
  saveLocalApplicantDossier,
  updateLocalInquiryStatus,
  updateLocalLoanAdmin,
  updateLocalPolicy,
  upsertLocalProfile,
  upsertLocalWalletAdmin,
  withdrawFromLocalWallet,
} from './localPortalService';
import type {
  AdminWorkspaceData,
  ApplicantDossier,
  ClientWallet,
  CoverageCategory,
  CustomerProfile,
  EmploymentType,
  InquiryStatus,
  InsurancePolicy,
  LoanApplication,
  LoanStatus,
  LoanType,
  PaymentMethod,
  ProductInterest,
  RecordSource,
  Repayment,
  WalletStatus,
  WalletTransaction,
} from '../types/finance';

function isFirebaseAuthenticated(): boolean {
  return Boolean(auth.currentUser?.uid);
}

export function isFirebaseAdminUser(): boolean {
  const email = auth.currentUser?.email?.toLowerCase();
  return Boolean(auth.currentUser?.emailVerified && email === ADMIN_EMAIL);
}

export async function loadPortalRecords(uid: string): Promise<{
  profile: CustomerProfile | null;
  dossier: ApplicantDossier | null;
  loans: LoanApplication[];
  policies: InsurancePolicy[];
  repayments: Repayment[];
  wallet: ClientWallet;
  walletTransactions: WalletTransaction[];
}> {
  if (isFirebaseAuthenticated()) {
    const [profile, dossier, loans, policies, repayments, existingWallet, walletTransactions] =
      await Promise.all([
        fbFetchProfile(uid),
        fbFetchDossier(uid),
        fbFetchLoans(uid),
        fbFetchPolicies(uid),
        fbFetchRepayments(uid),
        fetchUserWallet(uid),
        fetchUserWalletTransactions(uid),
      ]);

    const wallet =
      existingWallet ||
      (await ensureUserWalletExists(uid, {
        bankName: dossier?.bankName,
        bankAccountMasked: dossier?.bankAccountMasked,
        bankIfsc: dossier?.bankIfsc,
      }));

    return {
      profile,
      dossier: dossier || getLocalApplicantDossier(uid),
      loans,
      policies,
      repayments,
      wallet,
      walletTransactions,
    };
  }

  return {
    profile: getLocalProfile(uid),
    dossier: getLocalApplicantDossier(uid),
    loans: getLocalLoans(uid),
    policies: getLocalPolicies(uid),
    repayments: getLocalRepayments(uid),
    wallet: getLocalWallet(uid),
    walletTransactions: getLocalWalletTransactions(uid),
  };
}

export async function savePortalProfile(input: {
  fullName: string;
  email: string;
  phone: string;
  city: string;
  employmentType: EmploymentType;
  monthlyIncome: number;
  panMasked: string;
  kycStatus: 'Pending' | 'Verified';
}): Promise<CustomerProfile> {
  if (isFirebaseAuthenticated()) {
    return fbUpsertProfile(input);
  }
  createOrUpdateLocalSessionUser({
    fullName: input.fullName,
    email: input.email,
    phone: input.phone,
  });
  return upsertLocalProfile(input);
}

export async function savePortalDossier(dossier: ApplicantDossier): Promise<void> {
  saveLocalApplicantDossier(dossier);
  if (isFirebaseAuthenticated() && auth.currentUser) {
    const uid = auth.currentUser.uid;
    const attachedDocsSummary: string[] = [];
    if (dossier.documents.clientAadhaarFront) {
      attachedDocsSummary.push(`Aadhaar Front: ${dossier.documents.clientAadhaarFront.fileName}`);
    }
    if (dossier.documents.clientAadhaarBack) {
      attachedDocsSummary.push(`Aadhaar Back: ${dossier.documents.clientAadhaarBack.fileName}`);
    }
    if (dossier.documents.clientPanDoc) {
      attachedDocsSummary.push(`PAN / ID Doc: ${dossier.documents.clientPanDoc.fileName}`);
    }
    if (dossier.documents.nomineeAadhaarFront) {
      attachedDocsSummary.push(`Nominee Aadhaar: ${dossier.documents.nomineeAadhaarFront.fileName}`);
    }
    if (dossier.documents.faceVerification) {
      attachedDocsSummary.push(`Client Selfie: ${dossier.documents.faceVerification.fileName}`);
    }

    await upsertApplicantDossierFirestore(
      {
        ...dossier,
        userId: uid,
        attachedDocsSummary,
      },
      uid
    );

    // Ensure client wallet exists with bank details attached
    const existing = await fetchUserWallet(uid);
    if (!existing) {
      await ensureUserWalletExists(uid, {
        bankName: dossier.bankName,
        bankAccountMasked: dossier.bankAccountMasked,
        bankIfsc: dossier.bankIfsc,
      });
    }
  } else {
    const uid = dossier.userId || getLocalProfile()?.uid || 'LOCAL-USER';
    upsertLocalWalletAdmin(uid, {
      bankName: dossier.bankName,
      bankAccountMasked: dossier.bankAccountMasked,
      bankIfsc: dossier.bankIfsc,
    });
  }
}

export async function submitPortalLoan(input: {
  loanType: LoanType;
  purpose: string;
  principalAmount: number;
  interestRateAnnual: number;
  tenureMonths: number;
}): Promise<string> {
  if (isFirebaseAuthenticated()) {
    return fbCreateLoan(input);
  }
  return createLocalLoan(input).id;
}

export async function submitPortalPolicy(input: {
  planName: string;
  coverageCategory: CoverageCategory;
  sumInsured: number;
  nomineeName: string;
}): Promise<string> {
  if (isFirebaseAuthenticated()) {
    return fbCreatePolicy(input);
  }
  return createLocalPolicy(input).id;
}

export async function recordPortalRepayment(
  loan: LoanApplication,
  paymentMethod: PaymentMethod
): Promise<string> {
  if (isFirebaseAuthenticated()) {
    return fbPayInstallment(loan, paymentMethod);
  }
  return payLocalInstallment(loan, paymentMethod);
}

export async function updatePortalPolicy(
  policyId: string,
  updates: { nomineeName?: string; status?: 'Active' | 'Cancelled' }
): Promise<void> {
  if (isFirebaseAuthenticated()) {
    return fbUpdatePolicy(policyId, updates);
  }
  updateLocalPolicy(policyId, updates);
}

export async function withdrawPortalWalletFunds(input: {
  uid: string;
  amount: number;
  otpEntered: string;
}): Promise<string> {
  if (isFirebaseAuthenticated()) {
    return withdrawFromFirestoreWallet({
      amount: input.amount,
      otpEntered: input.otpEntered,
    });
  }
  return withdrawFromLocalWallet({
    userId: input.uid,
    amount: input.amount,
    otpEntered: input.otpEntered,
  });
}

export async function submitPortalInquiry(input: {
  fullName: string;
  phone: string;
  productInterest: ProductInterest;
  message: string;
}): Promise<void> {
  if (isFirebaseAuthenticated()) {
    await submitAuthenticatedInquiry(input);
  } else {
    createLocalInquiry(input);
  }
}

// ==================== UNIFIED ADMIN WORKSPACE ====================

export async function loadAdminWorkspace(): Promise<AdminWorkspaceData> {
  const localCustomers = getAllLocalProfiles().map((data) => ({
    source: 'local' as RecordSource,
    data,
  }));
  const localDossiers = getAllLocalDossiers().map((data) => ({
    source: 'local' as RecordSource,
    data,
  }));
  const localLoans = getLocalLoans().map((data) => ({
    source: 'local' as RecordSource,
    data,
  }));
  const localPolicies = getLocalPolicies().map((data) => ({
    source: 'local' as RecordSource,
    data,
  }));
  const localWallets = getAllLocalWallets().map((data) => ({
    source: 'local' as RecordSource,
    data,
  }));
  const localWalletTxs = getAllLocalWalletTransactions().map((data) => ({
    source: 'local' as RecordSource,
    data,
  }));
  const localRepayments = getLocalRepayments().map((data) => ({
    source: 'local' as RecordSource,
    data,
  }));
  const localInquiries = getAllLocalInquiries().map((data) => ({
    source: 'local' as RecordSource,
    data,
  }));

  if (!isFirebaseAdminUser()) {
    return {
      customers: localCustomers,
      dossiers: localDossiers,
      loans: localLoans,
      policies: localPolicies,
      wallets: localWallets,
      walletTransactions: localWalletTxs,
      repayments: localRepayments,
      inquiries: localInquiries,
    };
  }

  const [
    fbCustomers,
    fbDossiers,
    fbLoans,
    fbPolicies,
    fbWallets,
    fbWalletTxs,
    fbRepayments,
    fbInquiries,
  ] = await Promise.all([
    fetchAllCustomersAdmin(),
    fetchAllDossiersAdmin(),
    fetchAllLoansAdmin(),
    fetchAllPoliciesAdmin(),
    fetchAllWalletsAdmin(),
    fetchAllWalletTransactionsAdmin(),
    fetchAllRepaymentsAdmin(),
    fetchAllInquiriesAdmin(),
  ]);

  return {
    customers: [
      ...fbCustomers.map((data) => ({ source: 'firebase' as RecordSource, data })),
      ...localCustomers,
    ],
    dossiers: [
      ...fbDossiers.map((data) => ({ source: 'firebase' as RecordSource, data })),
      ...localDossiers,
    ],
    loans: [
      ...fbLoans.map((data) => ({ source: 'firebase' as RecordSource, data })),
      ...localLoans,
    ],
    policies: [
      ...fbPolicies.map((data) => ({ source: 'firebase' as RecordSource, data })),
      ...localPolicies,
    ],
    wallets: [
      ...fbWallets.map((data) => ({ source: 'firebase' as RecordSource, data })),
      ...localWallets,
    ],
    walletTransactions: [
      ...fbWalletTxs.map((data) => ({ source: 'firebase' as RecordSource, data })),
      ...localWalletTxs,
    ],
    repayments: [
      ...fbRepayments.map((data) => ({ source: 'firebase' as RecordSource, data })),
      ...localRepayments,
    ],
    inquiries: [
      ...fbInquiries.map((data) => ({ source: 'firebase' as RecordSource, data })),
      ...localInquiries,
    ],
  };
}

export async function adminSaveCustomer(
  uid: string,
  source: RecordSource,
  input: {
    fullName: string;
    email: string;
    phone: string;
    city: string;
    employmentType: EmploymentType;
    monthlyIncome: number;
    panMasked: string;
    kycStatus: 'Pending' | 'Verified';
  }
): Promise<void> {
  if (source === 'firebase') {
    await fbUpsertProfile(input, uid);
    return;
  }
  upsertLocalProfile(input, uid);
}

export async function adminSaveDossier(
  uid: string,
  source: RecordSource,
  dossier: ApplicantDossier
): Promise<void> {
  if (source === 'firebase') {
    await upsertApplicantDossierFirestore(
      {
        ...dossier,
        userId: uid,
      },
      uid
    );
    return;
  }
  saveLocalApplicantDossier({ ...dossier, userId: uid });
}

export async function adminSaveLoan(
  loanId: string,
  source: RecordSource,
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
): Promise<void> {
  if (source === 'firebase') {
    await adminUpdateLoanFirestore(loanId, updates);
    return;
  }
  updateLocalLoanAdmin(loanId, updates);
}

export async function adminRemoveLoan(
  loanId: string,
  source: RecordSource
): Promise<void> {
  if (source === 'firebase') {
    await adminDeleteLoanFirestore(loanId);
    return;
  }
  deleteLocalLoanAdmin(loanId);
}

export async function adminSavePolicy(
  policyId: string,
  source: RecordSource,
  updates: {
    planName: string;
    coverageCategory: CoverageCategory;
    sumInsured: number;
    annualPremium: number;
    nomineeName: string;
    status: InsurancePolicy['status'];
    renewalDate: string;
  }
): Promise<void> {
  if (source === 'firebase') {
    await adminUpdatePolicyFirestore(policyId, updates);
    return;
  }
  updateLocalPolicy(policyId, updates);
}

export async function adminRemovePolicy(
  policyId: string,
  source: RecordSource
): Promise<void> {
  if (source === 'firebase') {
    await adminDeletePolicyFirestore(policyId);
    return;
  }
  deleteLocalPolicyAdmin(policyId);
}

export async function adminSaveWalletAndOtp(
  userId: string,
  source: RecordSource,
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
): Promise<void> {
  if (source === 'firebase') {
    await adminUpsertWalletFirestore(userId, input);
    return;
  }
  upsertLocalWalletAdmin(userId, input);
}

export async function adminSaveInquiryStatus(
  inquiryId: string,
  source: RecordSource,
  status: InquiryStatus
): Promise<void> {
  if (source === 'firebase') {
    await adminUpdateInquiryStatusFirestore(inquiryId, status);
    return;
  }
  updateLocalInquiryStatus(inquiryId, status);
}

export async function adminRemoveInquiry(
  inquiryId: string,
  source: RecordSource
): Promise<void> {
  if (source === 'firebase') {
    await adminDeleteInquiryFirestore(inquiryId);
    return;
  }
  deleteLocalInquiry(inquiryId);
}
