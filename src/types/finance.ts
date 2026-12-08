import type { Timestamp } from 'firebase/firestore';

export interface PortalUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  isLocalSession: boolean;
}

export type AppRoute =
  | 'home'
  | 'personal-loans'
  | 'business-loans'
  | 'insurance'
  | 'calculator'
  | 'apply'
  | 'signin'
  | 'dashboard'
  | 'admin';

export type EmploymentType =
  | 'Salaried'
  | 'Self-Employed'
  | 'Business Owner'
  | 'Professional';

export type KycStatus = 'Pending' | 'Verified';

export type LoanType =
  | 'Personal Loan'
  | 'Business Loan'
  | 'Working Capital'
  | 'Medical & Emergency';

export type LoanStatus = 'Under Review' | 'Approved' | 'Active' | 'Closed';

export type CoverageCategory =
  | 'Term Life'
  | 'Health Guard'
  | 'Loan Shield'
  | 'Business Asset';

export type PolicyStatus = 'Pending' | 'Active' | 'Cancelled';

export type PaymentMethod =
  | 'UPI'
  | 'NetBanking'
  | 'Auto-Debit NACH'
  | 'Debit Card';

export type ProductInterest =
  | 'Personal Loan'
  | 'Business Loan'
  | 'Insurance Coverage'
  | 'Existing Loan Support';

export type WalletStatus = 'Active' | 'Hold' | 'Frozen';
export type WalletTxType = 'Credit' | 'Withdrawal';
export type InquiryStatus = 'Pending' | 'Contacted' | 'Resolved';
export type RecordSource = 'firebase' | 'local';

export interface CustomerProfile {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  employmentType: EmploymentType;
  monthlyIncome: number;
  panMasked: string;
  kycStatus: KycStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LoanApplication {
  id: string;
  userId: string;
  applicationNumber: string;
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
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface InsurancePolicy {
  id: string;
  userId: string;
  policyNumber: string;
  planName: string;
  coverageCategory: CoverageCategory;
  sumInsured: number;
  annualPremium: number;
  nomineeName: string;
  status: PolicyStatus;
  renewalDate: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Repayment {
  id: string;
  userId: string;
  loanId: string;
  applicationNumber: string;
  amountPaid: number;
  paymentMethod: PaymentMethod;
  referenceCode: string;
  status: 'Completed';
  paidAt?: Timestamp;
}

export interface Inquiry {
  id: string;
  userId: string;
  fullName: string;
  phone: string;
  productInterest: ProductInterest;
  message: string;
  status?: InquiryStatus;
  createdAt?: Timestamp;
}

export interface ApplicationPreset {
  mode: 'loan' | 'insurance';
  loanType?: LoanType;
  principalAmount?: number;
  interestRateAnnual?: number;
  tenureMonths?: number;
  coverageCategory?: CoverageCategory;
  planName?: string;
  sumInsured?: number;
}

export interface UploadedDocPreview {
  fileName: string;
  dataUrl: string;
  isPdf: boolean;
}

export interface ApplicantDossier {
  userId?: string;
  clientCode: string;
  fullName: string;
  email: string;
  phone: string;
  dob: string;
  address: string;
  aadhaarMasked: string;
  panNumber: string;
  bankName: string;
  bankAccountMasked: string;
  bankIfsc: string;
  nomineeName: string;
  nomineePhone: string;
  attachedDocsSummary?: string[];
  documents: {
    clientAadhaarFront?: UploadedDocPreview;
    clientAadhaarBack?: UploadedDocPreview;
    clientPanDoc?: UploadedDocPreview;
    nomineeAadhaarFront?: UploadedDocPreview;
    faceVerification?: UploadedDocPreview;
  };
  submittedAtIso: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClientWallet {
  userId: string;
  balance: number;
  totalCredited: number;
  totalWithdrawn: number;
  withdrawalOtp: string;
  otpRequired: boolean;
  bankName: string;
  bankAccountMasked: string;
  bankIfsc: string;
  status: WalletStatus;
  updatedAt?: Timestamp;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  txReference: string;
  type: WalletTxType;
  amount: number;
  note: string;
  bankAccountMasked: string;
  otpUsed: string;
  status: 'Completed';
  createdAt?: Timestamp;
  createdAtIso?: string;
}

export interface AdminManagedRecord<T> {
  source: RecordSource;
  data: T;
}

export interface AdminWorkspaceData {
  customers: AdminManagedRecord<CustomerProfile>[];
  dossiers: AdminManagedRecord<ApplicantDossier>[];
  loans: AdminManagedRecord<LoanApplication>[];
  policies: AdminManagedRecord<InsurancePolicy>[];
  wallets: AdminManagedRecord<ClientWallet>[];
  walletTransactions: AdminManagedRecord<WalletTransaction>[];
  repayments: AdminManagedRecord<Repayment>[];
  inquiries: AdminManagedRecord<Inquiry>[];
}
