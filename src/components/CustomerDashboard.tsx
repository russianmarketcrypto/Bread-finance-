import { useState, type FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  FileText,
  Landmark,
  Lock,
  LogOut,
  Plus,
  Receipt,
  ShieldCheck,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import { formatINR } from '../lib/financeMath';
import {
  recordPortalRepayment,
  savePortalProfile,
  updatePortalPolicy,
  withdrawPortalWalletFunds,
} from '../services/portalService';
import type {
  ApplicantDossier,
  ApplicationPreset,
  ClientWallet,
  CustomerProfile,
  EmploymentType,
  InsurancePolicy,
  LoanApplication,
  PaymentMethod,
  PortalUser,
  Repayment,
  WalletTransaction,
} from '../types/finance';

interface CustomerDashboardProps {
  user: PortalUser;
  profile: CustomerProfile | null;
  dossier: ApplicantDossier | null;
  loans: LoanApplication[];
  policies: InsurancePolicy[];
  repayments: Repayment[];
  wallet: ClientWallet;
  walletTransactions: WalletTransaction[];
  loadingData: boolean;
  onRefresh: () => Promise<void>;
  onStartApplication: (preset: ApplicationPreset) => void;
  onSignOut: () => Promise<void>;
}

type DashTab =
  | 'overview'
  | 'wallet'
  | 'loans'
  | 'insurance'
  | 'repayments'
  | 'profile';

export function CustomerDashboard({
  user,
  profile,
  dossier,
  loans,
  policies,
  repayments,
  wallet,
  walletTransactions,
  loadingData,
  onRefresh,
  onStartApplication,
  onSignOut,
}: CustomerDashboardProps) {
  const [activeTab, setActiveTab] = useState<DashTab>('overview');
  const [payingLoan, setPayingLoan] = useState<LoanApplication | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [payBusy, setPayBusy] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<Repayment | null>(
    null
  );

  // Wallet Withdrawal + OTP modal state
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawOtpInput, setWithdrawOtpInput] = useState('');
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [withdrawError, setWithdrawError] = useState('');
  const [lastWithdrawalReceipt, setLastWithdrawalReceipt] = useState<{
    reference: string;
    amount: number;
    bank: string;
  } | null>(null);

  // Nominee modal state
  const [editingPolicy, setEditingPolicy] = useState<InsurancePolicy | null>(
    null
  );
  const [nomineeDraft, setNomineeDraft] = useState('');
  const [policyBusy, setPolicyBusy] = useState(false);

  // Profile editor state
  const [fullName, setFullName] = useState(
    profile?.fullName || user.displayName || ''
  );
  const [phone, setPhone] = useState(profile?.phone || '');
  const [city, setCity] = useState(profile?.city || '');
  const [employmentType, setEmploymentType] = useState<EmploymentType>(
    profile?.employmentType || 'Salaried'
  );
  const [monthlyIncome, setMonthlyIncome] = useState<number>(
    profile?.monthlyIncome || 75000
  );
  const [panMasked, setPanMasked] = useState(profile?.panMasked || '');
  const [profileSaving, setProfileSaving] = useState(false);

  const activeLoans = loans.filter((l) => l.status !== 'Closed');
  const totalOutstanding = activeLoans.reduce(
    (sum, l) => sum + l.outstandingBalance,
    0
  );
  const totalMonthlyEmi = activeLoans.reduce((sum, l) => sum + l.monthlyEmi, 0);
  const activePolicies = policies.filter((p) => p.status === 'Active');
  const totalCover = activePolicies.reduce((sum, p) => sum + p.sumInsured, 0);

  const openWithdrawModal = () => {
    setWithdrawError('');
    setWithdrawOtpInput('');
    setWithdrawAmount(wallet.balance > 0 ? String(wallet.balance) : '');
    setWithdrawModalOpen(true);
  };

  const handleWalletWithdraw = async (e: FormEvent) => {
    e.preventDefault();
    setWithdrawError('');
    const numericAmount = Math.round(Number(withdrawAmount));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setWithdrawError('Please enter a valid withdrawal amount.');
      return;
    }
    if (numericAmount > wallet.balance) {
      setWithdrawError(
        `Amount exceeds your available wallet balance of ${formatINR(wallet.balance)}.`
      );
      return;
    }
    if (wallet.otpRequired && !withdrawOtpInput.trim()) {
      setWithdrawError('Please enter your Withdrawal OTP to authorize transfer.');
      return;
    }

    setWithdrawBusy(true);
    try {
      const refCode = await withdrawPortalWalletFunds({
        uid: user.uid,
        amount: numericAmount,
        otpEntered: withdrawOtpInput.trim(),
      });
      await onRefresh();
      setWithdrawModalOpen(false);
      setLastWithdrawalReceipt({
        reference: refCode,
        amount: numericAmount,
        bank:
          wallet.bankAccountMasked ||
          dossier?.bankAccountMasked ||
          'Verified Bank Account',
      });
      setActionFeedback(
        `Withdrawal verified & completed (${refCode}) — ${formatINR(numericAmount)} transferred to bank.`
      );
    } catch (err) {
      setWithdrawError(
        err instanceof Error
          ? err.message
          : 'Could not verify OTP or process withdrawal.'
      );
    } finally {
      setWithdrawBusy(false);
    }
  };

  const handlePayEmi = async () => {
    if (!payingLoan) return;
    setPayBusy(true);
    setActionFeedback(null);
    try {
      const refCode = await recordPortalRepayment(payingLoan, paymentMethod);
      await onRefresh();
      setPayingLoan(null);
      setActionFeedback(
        `Installment confirmed (${refCode}) for ${payingLoan.applicationNumber}.`
      );
    } finally {
      setPayBusy(false);
    }
  };

  const handleUpdateNominee = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingPolicy || nomineeDraft.trim().length < 2) return;
    setPolicyBusy(true);
    try {
      await updatePortalPolicy(editingPolicy.id, {
        nomineeName: nomineeDraft.trim(),
      });
      await onRefresh();
      setEditingPolicy(null);
      setActionFeedback(
        `Updated nominee on policy ${editingPolicy.policyNumber}.`
      );
    } finally {
      setPolicyBusy(false);
    }
  };

  const handleCancelPolicy = async (policy: InsurancePolicy) => {
    setPolicyBusy(true);
    try {
      await updatePortalPolicy(policy.id, { status: 'Cancelled' });
      await onRefresh();
      setActionFeedback(`Policy ${policy.policyNumber} has been cancelled.`);
    } finally {
      setPolicyBusy(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setActionFeedback(null);
    try {
      await savePortalProfile({
        fullName,
        email: user.email || profile?.email || '',
        phone,
        city,
        employmentType,
        monthlyIncome,
        panMasked,
        kycStatus: panMasked.trim().length >= 4 ? 'Verified' : 'Pending',
      });
      await onRefresh();
      setActionFeedback('Customer KYC profile saved.');
    } finally {
      setProfileSaving(false);
    }
  };

  const bankDisplayName =
    wallet.bankName || dossier?.bankName || 'Disbursement Bank';
  const bankDisplayAcc =
    wallet.bankAccountMasked || dossier?.bankAccountMasked || 'Account Pending';
  const bankDisplayIfsc = wallet.bankIfsc || dossier?.bankIfsc || '';

  return (
    <section className="py-8 sm:py-12 bg-[#f4f7fb] min-h-[82vh] animate-page-fade">
      <div className="max-w-[1200px] mx-auto px-5 space-y-6">
        {/* Hero Account Card */}
        <div className="rounded-[22px] bg-gradient-to-br from-[#062a4e] via-[#0a4b78] to-[#0f7f8b] text-white p-7 sm:p-8 shadow-[0_18px_40px_rgba(6,42,78,0.16)] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[#8ce0df]">
              <span>Customer Portal</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                ID {dossier?.clientCode || user.uid.slice(0, 8).toUpperCase()}
              </span>
              <span aria-hidden="true">·</span>
              <span>KYC: {profile?.kycStatus || 'Pending'}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Welcome, {profile?.fullName || user.displayName || 'Customer'}
            </h1>
            <p className="text-sm text-white/80">{user.email}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                onStartApplication({
                  mode: 'loan',
                  loanType: 'Personal Loan',
                  principalAmount: 200000,
                  interestRateAnnual: 11.9,
                  tenureMonths: 24,
                })
              }
              className="px-5 py-2.5 rounded-full bg-white text-[#062a4e] hover:bg-[#e6f4f6] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Loan
            </button>
            <button
              type="button"
              onClick={() =>
                onStartApplication({
                  mode: 'insurance',
                  coverageCategory: 'Health Guard',
                  planName: 'Bread Health Guard Family',
                  sumInsured: 1000000,
                })
              }
              className="px-5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/20 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Insurance
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="px-4 py-2.5 rounded-full bg-transparent hover:bg-white/10 text-white/90 border border-white/25 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Clearing Wallet Quick Banner */}
        <div className="rounded-[20px] bg-white border-[1.5px] border-[#bae6fd] p-6 shadow-[0_8px_24px_rgba(6,42,78,0.06)] flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#e6f4f6] text-[#0f7f8b] flex items-center justify-center shrink-0">
              <Wallet className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#0f7f8b]">
                  Client Clearing Wallet
                </span>
                <span
                  className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${
                    wallet.status === 'Active'
                      ? 'bg-[#dcfce7] text-[#15803d]'
                      : 'bg-[#fef3c7] text-[#b45309]'
                  }`}
                >
                  {wallet.status}
                </span>
              </div>
              <p className="text-3xl font-extrabold text-[#062a4e] font-mono-num mt-0.5">
                {formatINR(wallet.balance)}
              </p>
              <p className="text-xs text-[#4b647d] mt-1">
                Linked Bank: <strong className="text-[#062a4e]">{bankDisplayName}</strong> ·{' '}
                <span className="font-mono-num">{bankDisplayAcc}</span>
                {bankDisplayIfsc ? ` (${bankDisplayIfsc})` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('wallet')}
              className="px-4 py-2.5 rounded-full border border-[#cbd5e1] bg-[#f8fafc] hover:bg-[#e6f4f6] text-xs font-bold text-[#062a4e] cursor-pointer"
            >
              Wallet Ledger ({walletTransactions.length})
            </button>
            <button
              type="button"
              onClick={openWithdrawModal}
              disabled={wallet.balance <= 0 || wallet.status !== 'Active'}
              className="px-5 py-2.5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-[0_6px_16px_rgba(15,127,139,0.26)] cursor-pointer transition-colors"
            >
              <ArrowUpRight className="w-4 h-4" />
              Withdraw to Bank (OTP)
            </button>
          </div>
        </div>

        {actionFeedback && (
          <div className="p-4 rounded-2xl bg-white border border-[#0f7f8b]/30 text-sm font-semibold text-[#062a4e] flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-2 text-[#15803d]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {actionFeedback}
            </span>
            <button
              type="button"
              onClick={() => setActionFeedback(null)}
              aria-label="Dismiss notification"
              className="text-[#4b647d] hover:text-[#05223e] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 4-Column KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#dce7f0] rounded-2xl p-5">
            <p className="text-xs font-semibold text-[#4b647d]">
              Outstanding Credit
            </p>
            <p className="text-2xl font-extrabold text-[#05223e] font-mono-num mt-1">
              {formatINR(totalOutstanding)}
            </p>
            <p className="text-xs text-[#4b647d] mt-1 tabular-nums">
              {activeLoans.length} active facility
            </p>
          </div>
          <div className="bg-white border border-[#dce7f0] rounded-2xl p-5">
            <p className="text-xs font-semibold text-[#4b647d]">
              Monthly EMI Obligation
            </p>
            <p className="text-2xl font-extrabold text-[#0f7f8b] font-mono-num mt-1">
              {formatINR(totalMonthlyEmi)}
            </p>
            <p className="text-xs text-[#4b647d] mt-1">
              {activeLoans[0]?.nextDueDate
                ? `Next due ${activeLoans[0].nextDueDate}`
                : 'No upcoming EMI'}
            </p>
          </div>
          <div className="bg-white border border-[#dce7f0] rounded-2xl p-5">
            <p className="text-xs font-semibold text-[#4b647d]">
              Total Insurance Cover
            </p>
            <p className="text-2xl font-extrabold text-[#05223e] font-mono-num mt-1">
              {formatINR(totalCover)}
            </p>
            <p className="text-xs text-[#4b647d] mt-1 tabular-nums">
              {activePolicies.length} active policy
            </p>
          </div>
          <div className="bg-white border border-[#dce7f0] rounded-2xl p-5">
            <p className="text-xs font-semibold text-[#4b647d]">
              Recorded Repayments
            </p>
            <p className="text-2xl font-extrabold text-[#05223e] font-mono-num mt-1">
              {repayments.length}
            </p>
            <p className="text-xs text-[#4b647d] mt-1">
              Verified digital receipts
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Customer portal sections"
          className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-[#dce7f0]"
        >
          {(
            [
              { id: 'overview', label: 'Overview' },
              {
                id: 'wallet',
                label: `Clearing Wallet (${formatINR(wallet.balance)})`,
              },
              { id: 'loans', label: `My Loans (${loans.length})` },
              { id: 'insurance', label: `Policies (${policies.length})` },
              { id: 'repayments', label: `Repayments (${repayments.length})` },
              { id: 'profile', label: 'Profile & KYC' },
            ] as { id: DashTab; label: string }[]
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#062a4e] text-white'
                    : 'text-[#4b647d] hover:text-[#05223e] hover:bg-[#f4f7fb]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {loadingData ? (
          <div className="bg-white border border-[#dce7f0] rounded-2xl p-8 space-y-4">
            <div className="h-5 w-48 bg-[#eef4f8] rounded animate-pulse" />
            <div className="h-16 w-full bg-[#f4f7fb] rounded-xl animate-pulse" />
            <div className="h-16 w-full bg-[#f4f7fb] rounded-xl animate-pulse" />
          </div>
        ) : (
          <>
            {/* OVERVIEW TAB */}
            {activeTab === 'overview' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-[#dce7f0] rounded-[20px] p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-[#05223e] flex items-center gap-2">
                      <CreditCard className="w-5 h-5 text-[#0f7f8b]" />
                      Active Loan Facilities
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('loans')}
                      className="text-xs font-bold text-[#0f7f8b] hover:underline cursor-pointer"
                    >
                      View all
                    </button>
                  </div>

                  {loans.length === 0 ? (
                    <div className="p-6 rounded-xl bg-[#f4f7fb] text-center space-y-3">
                      <p className="text-sm text-[#4b647d]">
                        No active loan facilities yet. Configure a personal or
                        business loan to get started.
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          onStartApplication({
                            mode: 'loan',
                            loanType: 'Personal Loan',
                            principalAmount: 200000,
                            interestRateAnnual: 11.9,
                            tenureMonths: 24,
                          })
                        }
                        className="px-5 py-2 rounded-full bg-[#0f7f8b] text-white text-xs font-bold cursor-pointer"
                      >
                        Apply for First Loan
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#eef4f8]">
                      {loans.slice(0, 3).map((loan) => (
                        <div
                          key={loan.id}
                          className="py-4 flex flex-wrap items-center justify-between gap-4"
                        >
                          <div>
                            <p className="text-xs font-mono-num text-[#4b647d]">
                              {loan.applicationNumber} · {loan.status}
                            </p>
                            <p className="text-base font-bold text-[#05223e]">
                              {loan.loanType}
                            </p>
                            <p className="text-xs text-[#4b647d] tabular-nums">
                              EMI {formatINR(loan.monthlyEmi)} ·{' '}
                              {loan.paidInstallments}/{loan.tenureMonths} paid
                            </p>
                          </div>
                          <div className="text-right space-y-1.5">
                            <p className="text-sm font-extrabold font-mono-num text-[#05223e]">
                              {formatINR(loan.outstandingBalance)} left
                            </p>
                            {loan.status !== 'Closed' && (
                              <button
                                type="button"
                                onClick={() => setPayingLoan(loan)}
                                className="px-4 py-1.5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-xs font-bold cursor-pointer"
                              >
                                Pay Next EMI
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 bg-white border border-[#dce7f0] rounded-[20px] p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-[#05223e] flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-[#0f7f8b]" />
                      Protection Policies
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('insurance')}
                      className="text-xs font-bold text-[#0f7f8b] hover:underline cursor-pointer"
                    >
                      Manage
                    </button>
                  </div>

                  {policies.length === 0 ? (
                    <div className="p-6 rounded-xl bg-[#f4f7fb] text-center space-y-3">
                      <p className="text-sm text-[#4b647d]">
                        No insurance policies on file. Protect your family or
                        business assets with instant coverage.
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          onStartApplication({
                            mode: 'insurance',
                            coverageCategory: 'Health Guard',
                            planName: 'Bread Health Guard Family',
                            sumInsured: 1000000,
                          })
                        }
                        className="px-5 py-2 rounded-full bg-[#062a4e] text-white text-xs font-bold cursor-pointer"
                      >
                        Add Protection Plan
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#eef4f8]">
                      {policies.slice(0, 3).map((pol) => (
                        <div key={pol.id} className="py-3.5 space-y-1">
                          <div className="flex items-center justify-between text-xs text-[#4b647d]">
                            <span className="font-mono-num">
                              {pol.policyNumber}
                            </span>
                            <span className="font-semibold text-[#0f7f8b]">
                              {pol.status}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-[#05223e]">
                            {pol.planName}
                          </p>
                          <p className="text-xs text-[#4b647d] font-mono-num">
                            Cover {formatINR(pol.sumInsured)} · Nominee:{' '}
                            {pol.nomineeName}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* WALLET & OTP WITHDRAWAL TAB */}
            {activeTab === 'wallet' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 rounded-[20px] bg-gradient-to-br from-[#062a4e] to-[#0f7f8b] text-white p-6 space-y-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#8ce0df]">
                        Available Balance
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-bold">
                        {wallet.status}
                      </span>
                    </div>
                    <p className="text-4xl font-extrabold font-mono-num">
                      {formatINR(wallet.balance)}
                    </p>
                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/15 text-xs">
                      <div>
                        <span className="text-white/70 block">Total Credited</span>
                        <strong className="text-sm font-mono-num">
                          {formatINR(wallet.totalCredited)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-white/70 block">Total Withdrawn</span>
                        <strong className="text-sm font-mono-num">
                          {formatINR(wallet.totalWithdrawn)}
                        </strong>
                      </div>
                    </div>

                    <div className="rounded-xl bg-white/10 p-3.5 text-xs space-y-1">
                      <p className="font-bold text-[#8ce0df] flex items-center gap-1.5">
                        <Landmark className="w-3.5 h-3.5" />
                        Disbursement Bank Account
                      </p>
                      <p className="font-semibold">{bankDisplayName}</p>
                      <p className="font-mono-num text-white/80">
                        A/c: {bankDisplayAcc} {bankDisplayIfsc ? `· IFSC: ${bankDisplayIfsc}` : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={openWithdrawModal}
                      disabled={wallet.balance <= 0 || wallet.status !== 'Active'}
                      className="w-full py-3 px-5 rounded-full bg-white text-[#062a4e] hover:bg-[#e6f4f6] disabled:opacity-50 text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <Lock className="w-3.5 h-3.5 text-[#0f7f8b]" />
                      <span>Withdraw Funds with OTP</span>
                    </button>
                  </div>

                  <div className="lg:col-span-7 bg-white border border-[#dce7f0] rounded-[20px] p-6 space-y-4">
                    <h2 className="text-lg font-bold text-[#05223e]">
                      Clearing Wallet Transactions
                    </h2>

                    {walletTransactions.length === 0 ? (
                      <div className="p-8 rounded-xl bg-[#f4f7fb] text-center text-sm text-[#4b647d]">
                        No wallet credits or bank withdrawals recorded yet. Once Admin approves and credits your sanctioned funds, they appear here for OTP-verified withdrawal.
                      </div>
                    ) : (
                      <div className="divide-y divide-[#eef4f8]">
                        {walletTransactions.map((tx) => (
                          <div
                            key={tx.id}
                            className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                  tx.type === 'Credit'
                                    ? 'bg-[#dcfce7] text-[#15803d]'
                                    : 'bg-[#e6f4f6] text-[#0f7f8b]'
                                }`}
                              >
                                {tx.type === 'Credit' ? (
                                  <ArrowDownLeft className="w-4 h-4" />
                                ) : (
                                  <ArrowUpRight className="w-4 h-4" />
                                )}
                              </div>
                              <div>
                                <p className="text-sm font-bold text-[#05223e]">
                                  {tx.note}
                                </p>
                                <p className="text-xs font-mono-num text-[#4b647d]">
                                  {tx.txReference} · {tx.bankAccountMasked}
                                </p>
                              </div>
                            </div>
                            <div className="text-right">
                              <p
                                className={`text-sm font-extrabold font-mono-num ${
                                  tx.type === 'Credit'
                                    ? 'text-[#15803d]'
                                    : 'text-[#062a4e]'
                                }`}
                              >
                                {tx.type === 'Credit' ? '+' : '-'}
                                {formatINR(tx.amount)}
                              </p>
                              <p className="text-[11px] text-[#4b647d] font-semibold">
                                {tx.status}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* LOANS TAB */}
            {activeTab === 'loans' && (
              <div className="bg-white border border-[#dce7f0] rounded-[20px] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h2 className="text-lg font-bold text-[#05223e]">
                    Loan Applications &amp; Repayment Schedules
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      onStartApplication({
                        mode: 'loan',
                        loanType: 'Personal Loan',
                        principalAmount: 200000,
                        interestRateAnnual: 11.9,
                        tenureMonths: 24,
                      })
                    }
                    className="px-4 py-2 rounded-full bg-[#0f7f8b] text-white text-xs font-bold cursor-pointer"
                  >
                    + Apply for Loan
                  </button>
                </div>

                {loans.length === 0 ? (
                  <p className="text-sm text-[#4b647d] py-8 text-center">
                    You have not submitted any loan applications yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[720px]">
                      <thead>
                        <tr className="border-b border-[#dce7f0] text-xs font-bold uppercase tracking-wider text-[#4b647d]">
                          <th className="py-3 pr-4">Application</th>
                          <th className="py-3 px-4">Type &amp; Purpose</th>
                          <th className="py-3 px-4 text-right">Principal</th>
                          <th className="py-3 px-4 text-right">Monthly EMI</th>
                          <th className="py-3 px-4 text-right">Outstanding</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 pl-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eef4f8] text-sm">
                        {loans.map((loan) => (
                          <tr key={loan.id} className="hover:bg-[#f8fbfd]">
                            <td className="py-3.5 pr-4 font-mono-num font-semibold text-[#05223e]">
                              {loan.applicationNumber}
                              <div className="text-xs font-sans font-normal text-[#4b647d]">
                                {loan.paidInstallments}/{loan.tenureMonths} EMIs
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-[#05223e]">
                                {loan.loanType}
                              </div>
                              <div className="text-xs text-[#4b647d]">
                                {loan.purpose} · {loan.interestRateAnnual}% p.a.
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono-num">
                              {formatINR(loan.principalAmount)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-[#0f7f8b]">
                              {formatINR(loan.monthlyEmi)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono-num font-bold text-[#05223e]">
                              {formatINR(loan.outstandingBalance)}
                            </td>
                            <td className="py-3.5 px-4 text-xs font-bold">
                              <span
                                className={
                                  loan.status === 'Closed'
                                    ? 'text-[#15803d]'
                                    : loan.status === 'Under Review'
                                    ? 'text-[#d97706]'
                                    : 'text-[#062a4e]'
                                }
                              >
                                {loan.status}
                              </span>
                            </td>
                            <td className="py-3.5 pl-4 text-right">
                              {loan.status !== 'Closed' ? (
                                <button
                                  type="button"
                                  onClick={() => setPayingLoan(loan)}
                                  className="px-4 py-1.5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-xs font-bold cursor-pointer"
                                >
                                  Pay EMI
                                </button>
                              ) : (
                                <span className="text-xs text-[#4b647d]">
                                  Settled
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* INSURANCE TAB */}
            {activeTab === 'insurance' && (
              <div className="bg-white border border-[#dce7f0] rounded-[20px] p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h2 className="text-lg font-bold text-[#05223e]">
                    Digital Insurance Policies
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      onStartApplication({
                        mode: 'insurance',
                        coverageCategory: 'Term Life',
                        planName: 'Bread Term Life Shield',
                        sumInsured: 10000000,
                      })
                    }
                    className="px-4 py-2 rounded-full bg-[#062a4e] text-white text-xs font-bold cursor-pointer"
                  >
                    + Issue New Policy
                  </button>
                </div>

                {policies.length === 0 ? (
                  <p className="text-sm text-[#4b647d] py-8 text-center">
                    No insurance policies issued yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {policies.map((pol) => (
                      <div
                        key={pol.id}
                        className="border border-[#dce7f0] rounded-2xl p-5 bg-[#f4f7fb] flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs text-[#4b647d]">
                            <span className="font-mono-num">
                              {pol.policyNumber}
                            </span>
                            <span
                              className={`font-bold ${
                                pol.status === 'Cancelled'
                                  ? 'text-[#dc2626]'
                                  : 'text-[#15803d]'
                              }`}
                            >
                              {pol.status}
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-[#05223e]">
                            {pol.planName}
                          </h3>
                          <p className="text-xs text-[#4b647d]">
                            {pol.coverageCategory} · Renewal {pol.renewalDate}
                          </p>
                        </div>

                        <div className="border-t border-[#dce7f0] pt-3 flex flex-wrap items-center justify-between gap-3">
                          <div className="text-xs">
                            <p className="font-mono-num font-bold text-[#05223e]">
                              Cover: {formatINR(pol.sumInsured)}
                            </p>
                            <p className="text-[#4b647d]">
                              Nominee: {pol.nomineeName}
                            </p>
                          </div>

                          {pol.status !== 'Cancelled' && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPolicy(pol);
                                  setNomineeDraft(pol.nomineeName);
                                }}
                                className="px-3 py-1.5 rounded-full border border-[#cbd5e1] bg-white text-xs font-bold text-[#062a4e] hover:bg-[#e6f4f6] cursor-pointer"
                              >
                                Edit Nominee
                              </button>
                              <button
                                type="button"
                                disabled={policyBusy}
                                onClick={() => handleCancelPolicy(pol)}
                                className="px-3 py-1.5 rounded-full border border-red-200 bg-white text-xs font-bold text-[#dc2626] hover:bg-red-50 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* REPAYMENTS TAB */}
            {activeTab === 'repayments' && (
              <div className="bg-white border border-[#dce7f0] rounded-[20px] p-6 space-y-4">
                <h2 className="text-lg font-bold text-[#05223e] flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-[#0f7f8b]" />
                  Verified Repayment Ledger
                </h2>

                {repayments.length === 0 ? (
                  <p className="text-sm text-[#4b647d] py-8 text-center">
                    No EMI repayments recorded yet. Pay an installment from your
                    loan ledger to generate a receipt.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[600px]">
                      <thead>
                        <tr className="border-b border-[#dce7f0] text-xs font-bold uppercase tracking-wider text-[#4b647d]">
                          <th className="py-3 pr-4">Reference</th>
                          <th className="py-3 px-4">Loan Account</th>
                          <th className="py-3 px-4">Method</th>
                          <th className="py-3 px-4 text-right">Amount</th>
                          <th className="py-3 pl-4 text-right">Receipt</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eef4f8] text-sm">
                        {repayments.map((rep) => (
                          <tr key={rep.id} className="hover:bg-[#f8fbfd]">
                            <td className="py-3 pr-4 font-mono-num font-semibold text-[#05223e]">
                              {rep.referenceCode}
                            </td>
                            <td className="py-3 px-4 font-mono-num text-[#4b647d]">
                              {rep.applicationNumber}
                            </td>
                            <td className="py-3 px-4 text-[#385066]">
                              {rep.paymentMethod}
                            </td>
                            <td className="py-3 px-4 text-right font-mono-num font-bold text-[#15803d]">
                              {formatINR(rep.amountPaid)}
                            </td>
                            <td className="py-3 pl-4 text-right">
                              <button
                                type="button"
                                onClick={() => setSelectedReceipt(rep)}
                                className="inline-flex items-center gap-1 text-xs font-bold text-[#0f7f8b] hover:underline cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                View
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* PROFILE TAB */}
            {activeTab === 'profile' && (
              <form
                onSubmit={handleSaveProfile}
                className="bg-white border border-[#dce7f0] rounded-[20px] p-6 sm:p-8 space-y-6 max-w-3xl"
              >
                <div className="flex items-center gap-2.5">
                  <UserCheck className="w-5 h-5 text-[#0f7f8b]" />
                  <h2 className="text-lg font-bold text-[#05223e]">
                    Customer KYC &amp; Income Profile
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label
                      htmlFor="prof-name"
                      className="block text-xs font-bold text-[#062a4e] mb-1.5"
                    >
                      Full Name
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-[#cbd5e1] text-sm text-[#05223e]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-phone"
                      className="block text-xs font-bold text-[#062a4e] mb-1.5"
                    >
                      Mobile Number
                    </label>
                    <input
                      id="prof-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-[#cbd5e1] text-sm text-[#05223e] font-mono-num"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-city"
                      className="block text-xs font-bold text-[#062a4e] mb-1.5"
                    >
                      City
                    </label>
                    <input
                      id="prof-city"
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-[#cbd5e1] text-sm text-[#05223e]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-emp"
                      className="block text-xs font-bold text-[#062a4e] mb-1.5"
                    >
                      Employment Type
                    </label>
                    <select
                      id="prof-emp"
                      value={employmentType}
                      onChange={(e) =>
                        setEmploymentType(e.target.value as EmploymentType)
                      }
                      className="w-full px-4 py-2.5 rounded-xl border border-[#cbd5e1] text-sm text-[#05223e] bg-white"
                    >
                      <option value="Salaried">Salaried</option>
                      <option value="Self-Employed">Self-Employed</option>
                      <option value="Business Owner">Business Owner</option>
                      <option value="Professional">Professional</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="prof-income"
                      className="block text-xs font-bold text-[#062a4e] mb-1.5"
                    >
                      Monthly Income (₹)
                    </label>
                    <input
                      id="prof-income"
                      type="number"
                      min={0}
                      value={monthlyIncome}
                      onChange={(e) =>
                        setMonthlyIncome(Number(e.target.value) || 0)
                      }
                      className="w-full px-4 py-2.5 rounded-xl border border-[#cbd5e1] text-sm text-[#05223e] font-mono-num"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-pan"
                      className="block text-xs font-bold text-[#062a4e] mb-1.5"
                    >
                      PAN Number / Masked ID
                    </label>
                    <input
                      id="prof-pan"
                      type="text"
                      required
                      maxLength={12}
                      value={panMasked}
                      onChange={(e) =>
                        setPanMasked(e.target.value.toUpperCase())
                      }
                      className="w-full px-4 py-2.5 rounded-xl border border-[#cbd5e1] text-sm text-[#05223e] font-mono-num uppercase"
                    />
                  </div>
                </div>

                {dossier && (
                  <div className="rounded-xl bg-[#f0f9ff] border border-[#bae6fd] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-[#4b647d] block">Client ID &amp; DOB</span>
                      <strong className="text-[#062a4e]">
                        {dossier.clientCode} · {dossier.dob}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#4b647d] block">Aadhaar Reference</span>
                      <strong className="text-[#062a4e] font-mono-num">
                        {dossier.aadhaarMasked}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#4b647d] block">Disbursement Bank</span>
                      <strong className="text-[#062a4e]">
                        {dossier.bankName} ({dossier.bankAccountMasked})
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#4b647d] block">Nominee</span>
                      <strong className="text-[#062a4e]">
                        {dossier.nomineeName} ({dossier.nomineePhone})
                      </strong>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={profileSaving}
                  className="px-6 py-3 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-xs font-bold cursor-pointer"
                >
                  {profileSaving ? 'Saving Profile...' : 'Save KYC Profile'}
                </button>
              </form>
            )}
          </>
        )}
      </div>

      {/* OTP WITHDRAWAL MODAL */}
      {withdrawModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Withdraw Funds from Clearing Wallet"
          className="fixed inset-0 z-50 bg-[#05223e]/65 backdrop-blur-xs flex items-center justify-center p-5"
        >
          <form
            onSubmit={handleWalletWithdraw}
            className="bg-white rounded-[22px] border border-[#c5d8e6] max-w-md w-full p-7 space-y-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b]">
                  OTP-Verified Bank Transfer
                </p>
                <h3 className="text-xl font-extrabold text-[#05223e]">
                  Withdraw Wallet Funds
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setWithdrawModalOpen(false)}
                aria-label="Close withdrawal modal"
                className="p-1.5 rounded-lg hover:bg-[#f4f7fb] text-[#4b647d] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-[#f0f9ff] border border-[#bae6fd] space-y-1">
              <p className="text-xs text-[#4b647d]">Available Wallet Balance</p>
              <p className="text-3xl font-extrabold text-[#062a4e] font-mono-num">
                {formatINR(wallet.balance)}
              </p>
              <p className="text-xs text-[#4b647d]">
                Destination: {bankDisplayName} · {bankDisplayAcc}
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="wdr-amount"
                  className="text-xs font-bold text-[#062a4e]"
                >
                  Withdrawal Amount (₹)
                </label>
                <button
                  type="button"
                  onClick={() => setWithdrawAmount(String(wallet.balance))}
                  className="text-[11px] font-bold text-[#0f7f8b] hover:underline cursor-pointer"
                >
                  Use Full Balance
                </button>
              </div>
              <input
                id="wdr-amount"
                type="number"
                min={1}
                max={wallet.balance}
                required
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#cbd5e1] text-sm font-mono-num font-bold text-[#05223e]"
              />
            </div>

            <div>
              <label
                htmlFor="wdr-otp"
                className="block text-xs font-bold text-[#062a4e] mb-1.5"
              >
                Withdrawal OTP (Issued by Bread Finance Admin) *
              </label>
              <input
                id="wdr-otp"
                type="text"
                inputMode="numeric"
                maxLength={12}
                required={wallet.otpRequired}
                value={withdrawOtpInput}
                onChange={(e) => setWithdrawOtpInput(e.target.value)}
                placeholder="Enter 4–6 digit Admin OTP"
                className="w-full px-4 py-2.5 rounded-xl border border-[#cbd5e1] text-sm font-mono-num font-bold tracking-widest text-[#05223e]"
              />
              <p className="text-[11px] text-[#4b647d] mt-1">
                Enter the security OTP configured in Admin Panel for your account to release funds.
              </p>
            </div>

            {withdrawError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-[#dc2626]"
              >
                {withdrawError}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setWithdrawModalOpen(false)}
                className="px-4 py-2.5 rounded-full border border-[#cbd5e1] text-xs font-bold text-[#4b647d] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={withdrawBusy}
                className="px-6 py-2.5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {withdrawBusy ? 'Verifying OTP...' : 'Verify OTP & Withdraw'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* WITHDRAWAL RECEIPT MODAL */}
      {lastWithdrawalReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bank Withdrawal Confirmed"
          className="fixed inset-0 z-50 bg-[#05223e]/65 backdrop-blur-xs flex items-center justify-center p-5"
        >
          <div className="bg-white rounded-[22px] border border-[#86efac] max-w-md w-full p-7 space-y-5 shadow-xl">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-[#dcfce7] text-[#15803d] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#15803d]">
                OTP Verified · Bank Transfer Initiated
              </p>
              <h3 className="text-xl font-extrabold text-[#062a4e]">
                {formatINR(lastWithdrawalReceipt.amount)} Withdrawn
              </h3>
            </div>

            <dl className="divide-y divide-[#dce7f0] text-sm border-t border-b border-[#dce7f0]">
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#4b647d]">Reference</dt>
                <dd className="font-mono-num font-bold text-[#05223e]">
                  {lastWithdrawalReceipt.reference}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#4b647d]">Bank Account</dt>
                <dd className="font-mono-num font-semibold text-[#05223e]">
                  {lastWithdrawalReceipt.bank}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#4b647d]">Remaining Wallet</dt>
                <dd className="font-mono-num font-extrabold text-[#0f7f8b]">
                  {formatINR(wallet.balance)}
                </dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={() => setLastWithdrawalReceipt(null)}
              className="w-full py-2.5 rounded-full bg-[#062a4e] text-white text-xs font-bold cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* PAY EMI MODAL */}
      {payingLoan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pay Loan EMI"
          className="fixed inset-0 z-50 bg-[#05223e]/65 backdrop-blur-xs flex items-center justify-center p-5"
        >
          <div className="bg-white rounded-[22px] border border-[#c5d8e6] max-w-md w-full p-7 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b]">
                  Installment Payment
                </p>
                <h3 className="text-xl font-extrabold text-[#05223e]">
                  {payingLoan.applicationNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPayingLoan(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg hover:bg-[#f4f7fb] text-[#4b647d] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-[#f4f7fb] border border-[#dce7f0] space-y-1">
              <p className="text-xs text-[#4b647d]">Installment Amount Due</p>
              <p className="text-3xl font-extrabold text-[#062a4e] font-mono-num">
                {formatINR(
                  Math.min(payingLoan.monthlyEmi, payingLoan.outstandingBalance)
                )}
              </p>
              <p className="text-xs text-[#4b647d]">
                Installment #{payingLoan.paidInstallments + 1} of{' '}
                {payingLoan.tenureMonths}
              </p>
            </div>

            <div>
              <label
                htmlFor="pay-method"
                className="block text-xs font-bold text-[#062a4e] mb-1.5"
              >
                Select Payment Rail
              </label>
              <select
                id="pay-method"
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as PaymentMethod)
                }
                className="w-full px-4 py-2.5 rounded-xl border border-[#cbd5e1] text-sm text-[#05223e] bg-white"
              >
                <option value="UPI">UPI Instant Pay</option>
                <option value="NetBanking">NetBanking</option>
                <option value="Auto-Debit NACH">Auto-Debit NACH</option>
                <option value="Debit Card">Debit Card</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPayingLoan(null)}
                className="px-4 py-2.5 rounded-full border border-[#cbd5e1] text-xs font-bold text-[#4b647d] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePayEmi}
                disabled={payBusy}
                className="px-6 py-2.5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {payBusy ? 'Recording Payment...' : 'Confirm Payment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT NOMINEE MODAL */}
      {editingPolicy && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Update Policy Nominee"
          className="fixed inset-0 z-50 bg-[#05223e]/65 backdrop-blur-xs flex items-center justify-center p-5"
        >
          <form
            onSubmit={handleUpdateNominee}
            className="bg-white rounded-[22px] border border-[#c5d8e6] max-w-md w-full p-7 space-y-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b]">
                  Update Nominee
                </p>
                <h3 className="text-lg font-extrabold text-[#05223e]">
                  {editingPolicy.policyNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingPolicy(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg hover:bg-[#f4f7fb] text-[#4b647d] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label
                htmlFor="nom-edit"
                className="block text-xs font-bold text-[#062a4e] mb-1.5"
              >
                Beneficiary / Nominee Full Name
              </label>
              <input
                id="nom-edit"
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={nomineeDraft}
                onChange={(e) => setNomineeDraft(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#cbd5e1] text-sm text-[#05223e]"
              />
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditingPolicy(null)}
                className="px-4 py-2.5 rounded-full border border-[#cbd5e1] text-xs font-bold text-[#4b647d] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={policyBusy}
                className="px-6 py-2.5 rounded-full bg-[#062a4e] text-white text-xs font-bold cursor-pointer"
              >
                {policyBusy ? 'Saving...' : 'Save Nominee'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REPAYMENT RECEIPT MODAL */}
      {selectedReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="EMI Payment Receipt"
          className="fixed inset-0 z-50 bg-[#05223e]/65 backdrop-blur-xs flex items-center justify-center p-5"
        >
          <div className="bg-white rounded-[22px] border border-[#c5d8e6] max-w-md w-full p-7 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#15803d]">
                  Payment Receipt
                </p>
                <h3 className="text-lg font-extrabold text-[#05223e] font-mono-num">
                  {selectedReceipt.referenceCode}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                aria-label="Close receipt"
                className="p-1.5 rounded-lg hover:bg-[#f4f7fb] text-[#4b647d] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <dl className="divide-y divide-[#dce7f0] text-sm border-t border-b border-[#dce7f0]">
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#4b647d]">Loan Account</dt>
                <dd className="font-mono-num font-bold text-[#05223e]">
                  {selectedReceipt.applicationNumber}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#4b647d]">Payment Rail</dt>
                <dd className="font-semibold text-[#05223e]">
                  {selectedReceipt.paymentMethod}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#4b647d]">Amount Paid</dt>
                <dd className="font-mono-num font-extrabold text-[#15803d]">
                  {formatINR(selectedReceipt.amountPaid)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#4b647d]">Status</dt>
                <dd className="font-bold text-[#15803d]">
                  {selectedReceipt.status}
                </dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={() => setSelectedReceipt(null)}
              className="w-full py-2.5 rounded-full bg-[#062a4e] text-white text-xs font-bold cursor-pointer"
            >
              Close Receipt
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
