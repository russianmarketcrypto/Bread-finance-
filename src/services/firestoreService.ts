import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  calculateMonthlyEmi,
  estimateAnnualPremium,
  FIELD_LIMITS,
  formatNextMonthDueDate,
  formatNextYearRenewalDate,
  generateCode,
} from '../lib/financeMath';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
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
  ProductInterest,
  Repayment,
  WalletStatus,
  WalletTransaction,
} from '../types/finance';

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Authentication required before accessing customer records.');
  }
  return uid;
}

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export async function fetchCustomerProfile(
  uid: string
): Promise<CustomerProfile | null> {
  const path = `customers/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'customers', uid));
    if (!snap.exists()) return null;
    return snap.data() as CustomerProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertCustomerProfile(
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
): Promise<CustomerProfile> {
  const uid = targetUid || requireUid();
  const path = `customers/${uid}`;
  const existing = await fetchCustomerProfile(uid);

  const sanitizedName = clampString(input.fullName, FIELD_LIMITS.FULL_NAME_MAX);
  const sanitizedPhone = clampString(input.phone, FIELD_LIMITS.PHONE_MAX);
  const sanitizedCity = clampString(input.city, FIELD_LIMITS.CITY_MAX);
  const sanitizedPan = clampString(input.panMasked.toUpperCase(), FIELD_LIMITS.PAN_MAX);
  const sanitizedIncome = Math.max(0, Math.min(100000000, Math.round(input.monthlyIncome)));

  if (!existing) {
    const email = clampString(
      input.email || auth.currentUser?.email || 'customer@breadfinance.in',
      160
    );
    try {
      await setDoc(doc(db, 'customers', uid), {
        uid,
        fullName: sanitizedName,
        email,
        phone: sanitizedPhone,
        city: sanitizedCity,
        employmentType: input.employmentType,
        monthlyIncome: sanitizedIncome,
        panMasked: sanitizedPan,
        kycStatus: input.kycStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(doc(db, 'customers', uid), {
        fullName: sanitizedName,
        phone: sanitizedPhone,
        city: sanitizedCity,
        employmentType: input.employmentType,
        monthlyIncome: sanitizedIncome,
        panMasked: sanitizedPan,
        kycStatus: input.kycStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  const updated = await fetchCustomerProfile(uid);
  return (
    updated ?? {
      uid,
      fullName: sanitizedName,
      email: input.email,
      phone: sanitizedPhone,
      city: sanitizedCity,
      employmentType: input.employmentType,
      monthlyIncome: sanitizedIncome,
      panMasked: sanitizedPan,
      kycStatus: input.kycStatus,
    }
  );
}

export async function fetchApplicantDossier(
  uid: string
): Promise<ApplicantDossier | null> {
  const path = `applicantDossiers/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'applicantDossiers', uid));
    if (!snap.exists()) return null;
    const raw = snap.data() as Record<string, unknown>;
    return {
      userId: String(raw.userId || uid),
      clientCode: String(raw.clientCode || 'BF-1000'),
      fullName: String(raw.fullName || ''),
      email: String(raw.email || ''),
      phone: String(raw.phone || ''),
      dob: String(raw.dob || ''),
      address: String(raw.address || ''),
      aadhaarMasked: String(raw.aadhaarMasked || ''),
      panNumber: String(raw.panNumber || ''),
      bankName: String(raw.bankName || ''),
      bankAccountMasked: String(raw.bankAccountMasked || ''),
      bankIfsc: String(raw.bankIfsc || ''),
      nomineeName: String(raw.nomineeName || ''),
      nomineePhone: String(raw.nomineePhone || ''),
      attachedDocsSummary: Array.isArray(raw.attachedDocsSummary)
        ? (raw.attachedDocsSummary as string[])
        : [],
      documents: {},
      submittedAtIso: new Date().toISOString(),
      createdAt: raw.createdAt as ApplicantDossier['createdAt'],
      updatedAt: raw.updatedAt as ApplicantDossier['updatedAt'],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertApplicantDossierFirestore(
  input: Omit<ApplicantDossier, 'documents' | 'submittedAtIso'>,
  targetUid?: string
): Promise<void> {
  const uid = targetUid || requireUid();
  const path = `applicantDossiers/${uid}`;
  const existing = await fetchApplicantDossier(uid);

  const attachedDocsSummary = (input.attachedDocsSummary || [])
    .slice(0, 10)
    .map((item) => clampString(item, 120))
    .filter(Boolean);

  const basePayload = {
    userId: uid,
    clientCode: clampString(input.clientCode || generateCode('BF'), 30),
    fullName: clampString(input.fullName || 'Customer', 120),
    email: clampString(input.email || 'customer@breadfinance.in', 160),
    phone: clampString(input.phone || '0000000000', 20),
    dob: clampString(input.dob || '1995-01-01', 30),
    address: clampString(input.address || 'India', 300),
    aadhaarMasked: clampString(input.aadhaarMasked || 'XXXX-XXXX-0000', 24),
    panNumber: clampString((input.panNumber || 'PENDING').toUpperCase(), 12),
    bankName: clampString(input.bankName || 'Primary Bank', 120),
    bankAccountMasked: clampString(input.bankAccountMasked || 'XXXX0000', 40),
    bankIfsc: clampString((input.bankIfsc || 'SBIN0000001').toUpperCase(), 20),
    nomineeName: clampString(input.nomineeName || 'Nominee', 100),
    nomineePhone: clampString(input.nomineePhone || '0000000000', 20),
    attachedDocsSummary,
  };

  if (!existing) {
    try {
      await setDoc(doc(db, 'applicantDossiers', uid), {
        ...basePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(doc(db, 'applicantDossiers', uid), {
        ...basePayload,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function fetchUserLoans(uid: string): Promise<LoanApplication[]> {
  const path = 'loanApplications';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LoanApplication, 'id'>),
      }))
      .sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() ?? 0;
        const bTime = b.createdAt?.toMillis?.() ?? 0;
        return bTime - aTime;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createLoanApplication(input: {
  loanType: LoanType;
  purpose: string;
  principalAmount: number;
  interestRateAnnual: number;
  tenureMonths: number;
}): Promise<string> {
  const uid = requireUid();
  const docRef = doc(collection(db, 'loanApplications'));
  const path = `loanApplications/${docRef.id}`;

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

  try {
    await setDoc(docRef, {
      userId: uid,
      applicationNumber: generateCode('BF-LN'),
      loanType: input.loanType,
      purpose: clampString(input.purpose || input.loanType, FIELD_LIMITS.PURPOSE_MAX),
      principalAmount,
      interestRateAnnual,
      tenureMonths,
      monthlyEmi,
      outstandingBalance: principalAmount,
      paidInstallments: 0,
      status: 'Under Review',
      nextDueDate: formatNextMonthDueDate(1),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserPolicies(
  uid: string
): Promise<InsurancePolicy[]> {
  const path = 'insurancePolicies';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<InsurancePolicy, 'id'>),
      }))
      .sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() ?? 0;
        const bTime = b.createdAt?.toMillis?.() ?? 0;
        return bTime - aTime;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createInsurancePolicy(input: {
  planName: string;
  coverageCategory: CoverageCategory;
  sumInsured: number;
  nomineeName: string;
}): Promise<string> {
  const uid = requireUid();
  const docRef = doc(collection(db, 'insurancePolicies'));
  const path = `insurancePolicies/${docRef.id}`;

  const sumInsured = Math.max(
    FIELD_LIMITS.SUM_INSURED_MIN,
    Math.min(FIELD_LIMITS.SUM_INSURED_MAX, Math.round(input.sumInsured))
  );
  const annualPremium = estimateAnnualPremium(input.coverageCategory, sumInsured);

  try {
    await setDoc(docRef, {
      userId: uid,
      policyNumber: generateCode('BF-POL'),
      planName: clampString(input.planName, 120),
      coverageCategory: input.coverageCategory,
      sumInsured,
      annualPremium,
      nomineeName: clampString(input.nomineeName, FIELD_LIMITS.NOMINEE_MAX),
      status: 'Active',
      renewalDate: formatNextYearRenewalDate(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePolicyDetails(
  policyId: string,
  updates: { nomineeName?: string; status?: 'Active' | 'Cancelled' }
): Promise<void> {
  const path = `insurancePolicies/${policyId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.nomineeName !== undefined) {
      payload.nomineeName = clampString(
        updates.nomineeName,
        FIELD_LIMITS.NOMINEE_MAX
      );
    }
    if (updates.status !== undefined) {
      payload.status = updates.status;
    }
    await updateDoc(doc(db, 'insurancePolicies', policyId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserRepayments(uid: string): Promise<Repayment[]> {
  const path = 'repayments';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Repayment, 'id'>),
      }))
      .sort((a, b) => {
        const aTime = a.paidAt?.toMillis?.() ?? 0;
        const bTime = b.paidAt?.toMillis?.() ?? 0;
        return bTime - aTime;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function payLoanInstallment(
  loan: LoanApplication,
  paymentMethod: PaymentMethod
): Promise<string> {
  const uid = requireUid();
  const repaymentRef = doc(collection(db, 'repayments'));
  const loanRef = doc(db, 'loanApplications', loan.id);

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

  try {
    const batch = writeBatch(db);
    const referenceCode = generateCode('BF-PAY');

    batch.set(repaymentRef, {
      userId: uid,
      loanId: loan.id,
      applicationNumber: loan.applicationNumber,
      amountPaid: Math.max(1, installmentAmount),
      paymentMethod,
      referenceCode,
      status: 'Completed',
      paidAt: serverTimestamp(),
    });

    batch.update(loanRef, {
      outstandingBalance: nextBalance,
      paidInstallments: nextPaidCount,
      status: nextStatus,
      nextDueDate:
        nextStatus === 'Closed'
          ? 'Paid in Full'
          : formatNextMonthDueDate(nextPaidCount + 1),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return referenceCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `repayments/${repaymentRef.id}`);
  }
}

export async function submitAuthenticatedInquiry(input: {
  fullName: string;
  phone: string;
  productInterest: ProductInterest;
  message: string;
}): Promise<string> {
  const uid = requireUid();
  const docRef = doc(collection(db, 'inquiries'));
  const path = `inquiries/${docRef.id}`;
  try {
    await setDoc(docRef, {
      userId: uid,
      fullName: clampString(input.fullName, FIELD_LIMITS.FULL_NAME_MAX),
      phone: clampString(input.phone, FIELD_LIMITS.PHONE_MAX),
      productInterest: input.productInterest,
      message: clampString(input.message, FIELD_LIMITS.MESSAGE_MAX),
      status: 'Pending',
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ==================== CLIENT WALLET & OTP WITHDRAWAL ====================

export async function fetchUserWallet(uid: string): Promise<ClientWallet | null> {
  const path = `wallets/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'wallets', uid));
    if (!snap.exists()) return null;
    return snap.data() as ClientWallet;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureUserWalletExists(
  uid: string,
  bankInfo?: {
    bankName?: string;
    bankAccountMasked?: string;
    bankIfsc?: string;
  }
): Promise<ClientWallet> {
  const existing = await fetchUserWallet(uid);
  if (existing) return existing;

  const path = `wallets/${uid}`;
  const payload = {
    userId: uid,
    balance: 0,
    totalCredited: 0,
    totalWithdrawn: 0,
    withdrawalOtp: '',
    otpRequired: true,
    bankName: clampString(bankInfo?.bankName || '', 120),
    bankAccountMasked: clampString(bankInfo?.bankAccountMasked || '', 40),
    bankIfsc: clampString((bankInfo?.bankIfsc || '').toUpperCase(), 20),
    status: 'Active' as WalletStatus,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'wallets', uid), payload);
    return {
      userId: uid,
      balance: 0,
      totalCredited: 0,
      totalWithdrawn: 0,
      withdrawalOtp: '',
      otpRequired: true,
      bankName: payload.bankName,
      bankAccountMasked: payload.bankAccountMasked,
      bankIfsc: payload.bankIfsc,
      status: 'Active',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserWalletTransactions(
  uid: string
): Promise<WalletTransaction[]> {
  const path = 'walletTransactions';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<WalletTransaction, 'id'>),
      }))
      .sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() ?? 0;
        const bTime = b.createdAt?.toMillis?.() ?? 0;
        return bTime - aTime;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function withdrawFromFirestoreWallet(input: {
  amount: number;
  otpEntered: string;
}): Promise<string> {
  const uid = requireUid();
  const wallet = await fetchUserWallet(uid);
  if (!wallet) {
    throw new Error('Clearing wallet has not been activated yet.');
  }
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
      throw new Error('Invalid Withdrawal OTP. Please check with Bread Finance Admin and try again.');
    }
  }

  const walletRef = doc(db, 'wallets', uid);
  const txRef = doc(collection(db, 'walletTransactions'));
  const txReference = generateCode('BF-WDR');

  try {
    const batch = writeBatch(db);
    batch.update(walletRef, {
      balance: wallet.balance - amount,
      totalWithdrawn: wallet.totalWithdrawn + amount,
      updatedAt: serverTimestamp(),
    });
    batch.set(txRef, {
      userId: uid,
      txReference,
      type: 'Withdrawal',
      amount,
      note: `Bank Withdrawal to ${wallet.bankName || 'Verified Bank Account'}`,
      bankAccountMasked: wallet.bankAccountMasked || 'Verified Account',
      otpUsed: enteredOtp,
      status: 'Completed',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return txReference;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `walletTransactions/${txRef.id}`);
  }
}

// ==================== ADMIN FULL COLLECTION QUERIES & MUTATIONS ====================

export async function fetchAllCustomersAdmin(): Promise<CustomerProfile[]> {
  const path = 'customers';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => d.data() as CustomerProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllDossiersAdmin(): Promise<ApplicantDossier[]> {
  const path = 'applicantDossiers';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      return {
        userId: String(raw.userId || d.id),
        clientCode: String(raw.clientCode || 'BF-1000'),
        fullName: String(raw.fullName || ''),
        email: String(raw.email || ''),
        phone: String(raw.phone || ''),
        dob: String(raw.dob || ''),
        address: String(raw.address || ''),
        aadhaarMasked: String(raw.aadhaarMasked || ''),
        panNumber: String(raw.panNumber || ''),
        bankName: String(raw.bankName || ''),
        bankAccountMasked: String(raw.bankAccountMasked || ''),
        bankIfsc: String(raw.bankIfsc || ''),
        nomineeName: String(raw.nomineeName || ''),
        nomineePhone: String(raw.nomineePhone || ''),
        attachedDocsSummary: Array.isArray(raw.attachedDocsSummary)
          ? (raw.attachedDocsSummary as string[])
          : [],
        documents: {},
        submittedAtIso: new Date().toISOString(),
        createdAt: raw.createdAt as ApplicantDossier['createdAt'],
        updatedAt: raw.updatedAt as ApplicantDossier['updatedAt'],
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllLoansAdmin(): Promise<LoanApplication[]> {
  const path = 'loanApplications';
  try {
    const snap = await getDocs(query(collection(db, path), limit(150)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<LoanApplication, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllPoliciesAdmin(): Promise<InsurancePolicy[]> {
  const path = 'insurancePolicies';
  try {
    const snap = await getDocs(query(collection(db, path), limit(150)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<InsurancePolicy, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllWalletsAdmin(): Promise<ClientWallet[]> {
  const path = 'wallets';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => d.data() as ClientWallet);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllWalletTransactionsAdmin(): Promise<WalletTransaction[]> {
  const path = 'walletTransactions';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<WalletTransaction, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllRepaymentsAdmin(): Promise<Repayment[]> {
  const path = 'repayments';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Repayment, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllInquiriesAdmin(): Promise<Inquiry[]> {
  const path = 'inquiries';
  try {
    const snap = await getDocs(query(collection(db, path), limit(150)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Inquiry, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateLoanFirestore(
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
): Promise<void> {
  const path = `loanApplications/${loanId}`;
  try {
    await updateDoc(doc(db, 'loanApplications', loanId), {
      loanType: updates.loanType,
      purpose: clampString(updates.purpose, FIELD_LIMITS.PURPOSE_MAX),
      principalAmount: Math.max(
        FIELD_LIMITS.LOAN_MIN,
        Math.min(FIELD_LIMITS.LOAN_MAX, Math.round(updates.principalAmount))
      ),
      interestRateAnnual: Math.max(
        FIELD_LIMITS.RATE_MIN,
        Math.min(FIELD_LIMITS.RATE_MAX, Number(updates.interestRateAnnual.toFixed(2)))
      ),
      tenureMonths: Math.max(
        FIELD_LIMITS.TENURE_MIN,
        Math.min(FIELD_LIMITS.TENURE_MAX, Math.round(updates.tenureMonths))
      ),
      monthlyEmi: Math.max(1, Math.min(5000000, Math.round(updates.monthlyEmi))),
      outstandingBalance: Math.max(
        0,
        Math.min(20000000, Math.round(updates.outstandingBalance))
      ),
      paidInstallments: Math.max(
        0,
        Math.min(84, Math.round(updates.paidInstallments))
      ),
      status: updates.status,
      nextDueDate: clampString(updates.nextDueDate || '05 Next Month', 30),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteLoanFirestore(loanId: string): Promise<void> {
  const path = `loanApplications/${loanId}`;
  try {
    await deleteDoc(doc(db, 'loanApplications', loanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminUpdatePolicyFirestore(
  policyId: string,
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
  const path = `insurancePolicies/${policyId}`;
  try {
    await updateDoc(doc(db, 'insurancePolicies', policyId), {
      planName: clampString(updates.planName, 120),
      coverageCategory: updates.coverageCategory,
      sumInsured: Math.max(
        FIELD_LIMITS.SUM_INSURED_MIN,
        Math.min(FIELD_LIMITS.SUM_INSURED_MAX, Math.round(updates.sumInsured))
      ),
      annualPremium: Math.max(500, Math.min(500000, Math.round(updates.annualPremium))),
      nomineeName: clampString(updates.nomineeName, FIELD_LIMITS.NOMINEE_MAX),
      status: updates.status,
      renewalDate: clampString(updates.renewalDate, 30),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeletePolicyFirestore(policyId: string): Promise<void> {
  const path = `insurancePolicies/${policyId}`;
  try {
    await deleteDoc(doc(db, 'insurancePolicies', policyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminUpsertWalletFirestore(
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
): Promise<void> {
  const existing = await fetchUserWallet(userId);
  const prevBalance = existing?.balance ?? 0;
  const addAmt = Math.max(0, Math.round(input.addAmount || 0));
  const nextBalance =
    input.exactBalance !== undefined
      ? Math.max(0, Math.min(100000000, Math.round(input.exactBalance)))
      : Math.max(0, Math.min(100000000, prevBalance + addAmt));

  const delta = nextBalance - prevBalance;
  const nextTotalCredited =
    (existing?.totalCredited ?? 0) + (delta > 0 ? delta : 0);
  const nextTotalWithdrawn = existing?.totalWithdrawn ?? 0;

  const walletRef = doc(db, 'wallets', userId);
  const walletPayload = {
    userId,
    balance: nextBalance,
    totalCredited: nextTotalCredited,
    totalWithdrawn: nextTotalWithdrawn,
    withdrawalOtp: clampString(
      input.withdrawalOtp ?? existing?.withdrawalOtp ?? '',
      12
    ),
    otpRequired: input.otpRequired ?? existing?.otpRequired ?? true,
    bankName: clampString(input.bankName ?? existing?.bankName ?? '', 120),
    bankAccountMasked: clampString(
      input.bankAccountMasked ?? existing?.bankAccountMasked ?? '',
      40
    ),
    bankIfsc: clampString(
      (input.bankIfsc ?? existing?.bankIfsc ?? '').toUpperCase(),
      20
    ),
    status: input.status ?? existing?.status ?? 'Active',
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    if (existing) {
      batch.update(walletRef, walletPayload);
    } else {
      batch.set(walletRef, walletPayload);
    }

    if (delta > 0) {
      const txRef = doc(collection(db, 'walletTransactions'));
      batch.set(txRef, {
        userId,
        txReference: generateCode('BF-CR'),
        type: 'Credit',
        amount: delta,
        note: clampString(
          input.note || 'Wallet credit added by Bread Finance Admin',
          240
        ),
        bankAccountMasked: walletPayload.bankAccountMasked || 'Clearing Wallet',
        otpUsed: '',
        status: 'Completed',
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `wallets/${userId}`);
  }
}

export async function adminUpdateInquiryStatusFirestore(
  inquiryId: string,
  status: InquiryStatus
): Promise<void> {
  const path = `inquiries/${inquiryId}`;
  try {
    await updateDoc(doc(db, 'inquiries', inquiryId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteInquiryFirestore(inquiryId: string): Promise<void> {
  const path = `inquiries/${inquiryId}`;
  try {
    await deleteDoc(doc(db, 'inquiries', inquiryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
