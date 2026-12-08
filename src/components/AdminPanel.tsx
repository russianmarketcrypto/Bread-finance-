import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { signInWithPopup, type User } from 'firebase/auth';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  CreditCard,
  Edit3,
  Eye,
  FileText,
  KeyRound,
  Landmark,
  Lock,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  calculateMonthlyEmi,
  formatCompactINR,
  formatINR,
} from '../lib/financeMath';
import { auth, googleProvider } from '../lib/firebase';
import {
  ADMIN_EMAIL,
  isAdminStaffSession,
  setAdminStaffSession,
} from '../services/localPortalService';
import {
  adminRemoveInquiry,
  adminRemoveLoan,
  adminRemovePolicy,
  adminSaveCustomer,
  adminSaveDossier,
  adminSaveInquiryStatus,
  adminSaveLoan,
  adminSavePolicy,
  adminSaveWalletAndOtp,
  isFirebaseAdminUser,
  loadAdminWorkspace,
} from '../services/portalService';
import type {
  AdminManagedRecord,
  AdminWorkspaceData,
  ApplicantDossier,
  ClientWallet,
  CoverageCategory,
  CustomerProfile,
  EmploymentType,
  Inquiry,
  InquiryStatus,
  InsurancePolicy,
  KycStatus,
  LoanApplication,
  LoanStatus,
  LoanType,
  PolicyStatus,
  RecordSource,
  UploadedDocPreview,
  WalletStatus,
} from '../types/finance';

interface AdminPanelProps {
  firebaseUser: User | null;
  onRefreshActiveClient: () => Promise<void>;
  onExitAdmin: () => void;
}

type AdminTab =
  | 'overview'
  | 'applicants'
  | 'loans'
  | 'wallets'
  | 'policies'
  | 'inquiries';

interface UnifiedClientRow {
  key: string;
  uid: string;
  source: RecordSource;
  profile: CustomerProfile | null;
  dossier: ApplicantDossier | null;
  wallet: ClientWallet | null;
  loans: LoanApplication[];
  policies: InsurancePolicy[];
  displayName: string;
  email: string;
  phone: string;
  clientCode: string;
  kycStatus: KycStatus;
}

const EMPTY_WORKSPACE: AdminWorkspaceData = {
  customers: [],
  dossiers: [],
  loans: [],
  policies: [],
  wallets: [],
  walletTransactions: [],
  repayments: [],
  inquiries: [],
};

function generateSixDigitOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function AdminPanel({
  firebaseUser,
  onRefreshActiveClient,
  onExitAdmin,
}: AdminPanelProps) {
  const [staffUnlocked, setStaffUnlocked] = useState<boolean>(() =>
    isAdminStaffSession()
  );
  const [emailInput, setEmailInput] = useState(ADMIN_EMAIL);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [tab, setTab] = useState<AdminTab>('overview');
  const [search, setSearch] = useState('');
  const [loanFilter, setLoanFilter] = useState<LoanStatus | 'All'>('All');
  const [workspace, setWorkspace] = useState<AdminWorkspaceData>(EMPTY_WORKSPACE);
  const [loading, setLoading] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Modals
  const [editingClient, setEditingClient] = useState<UnifiedClientRow | null>(
    null
  );
  const [editingLoan, setEditingLoan] =
    useState<AdminManagedRecord<LoanApplication> | null>(null);
  const [editingPolicy, setEditingPolicy] =
    useState<AdminManagedRecord<InsurancePolicy> | null>(null);
  const [quickWalletModal, setQuickWalletModal] = useState<{
    uid: string;
    source: RecordSource;
    clientName: string;
    wallet: ClientWallet | null;
    mode: 'credit' | 'otp';
  } | null>(null);
  const [zoomedDoc, setZoomedDoc] = useState<{
    label: string;
    doc: UploadedDocPreview;
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const cloudAdminActive = Boolean(
    firebaseUser?.emailVerified &&
      firebaseUser.email?.toLowerCase() === ADMIN_EMAIL
  );
  const hasAdminAccess = cloudAdminActive || staffUnlocked;

  const fetchWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const data = await loadAdminWorkspace();
      setWorkspace(data);
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to load admin database records.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hasAdminAccess) {
      fetchWorkspace();
    }
  }, [hasAdminAccess, cloudAdminActive, fetchWorkspace]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setStatusBanner({ type, text });
  };

  const handleGoogleAdminLogin = async () => {
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await signInWithPopup(auth, googleProvider);
      const email = res.user.email?.toLowerCase() || '';
      if (email !== ADMIN_EMAIL) {
        setAuthError(
          `Signed in as ${res.user.email}. Cloud Firestore Admin rules allow ${ADMIN_EMAIL}. You can continue in Local Admin Workspace below or switch Google accounts.`
        );
      } else {
        setStaffUnlocked(true);
        setAdminStaffSession(true);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('Google sign-in popup was closed. Retry or open Local Admin Workspace below.');
      } else {
        setAuthError(
          'Google sign-in is unavailable in this window. Use Open Local Admin Workspace below.'
        );
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleStaffUnlock = (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (emailInput.trim().toLowerCase() !== ADMIN_EMAIL) {
      setAuthError(`Enter authorized admin email (${ADMIN_EMAIL}).`);
      return;
    }
    setAdminStaffSession(true);
    setStaffUnlocked(true);
  };

  const handleLockAdmin = () => {
    setAdminStaffSession(false);
    setStaffUnlocked(false);
    onExitAdmin();
  };

  // Merge all clients by (source + uid)
  const unifiedClients = useMemo<UnifiedClientRow[]>(() => {
    const map = new Map<string, UnifiedClientRow>();

    const getOrCreate = (uid: string, source: RecordSource): UnifiedClientRow => {
      const key = `${source}:${uid}`;
      const existing = map.get(key);
      if (existing) return existing;
      const created: UnifiedClientRow = {
        key,
        uid,
        source,
        profile: null,
        dossier: null,
        wallet: null,
        loans: [],
        policies: [],
        displayName: 'Unnamed Client',
        email: '',
        phone: '',
        clientCode: uid.slice(0, 10),
        kycStatus: 'Pending',
      };
      map.set(key, created);
      return created;
    };

    for (const rec of workspace.customers) {
      const row = getOrCreate(rec.data.uid, rec.source);
      row.profile = rec.data;
      row.displayName = rec.data.fullName || row.displayName;
      row.email = rec.data.email || row.email;
      row.phone = rec.data.phone || row.phone;
      row.kycStatus = rec.data.kycStatus;
    }

    for (const rec of workspace.dossiers) {
      const uid = rec.data.userId || 'LOCAL-USER';
      const row = getOrCreate(uid, rec.source);
      row.dossier = rec.data;
      if (row.displayName === 'Unnamed Client' && rec.data.fullName) {
        row.displayName = rec.data.fullName;
      }
      if (!row.email && rec.data.email) row.email = rec.data.email;
      if (!row.phone && rec.data.phone) row.phone = rec.data.phone;
      if (rec.data.clientCode) row.clientCode = rec.data.clientCode;
    }

    for (const rec of workspace.wallets) {
      const row = getOrCreate(rec.data.userId, rec.source);
      row.wallet = rec.data;
    }

    for (const rec of workspace.loans) {
      const row = getOrCreate(rec.data.userId, rec.source);
      row.loans.push(rec.data);
    }

    for (const rec of workspace.policies) {
      const row = getOrCreate(rec.data.userId, rec.source);
      row.policies.push(rec.data);
    }

    return Array.from(map.values());
  }, [workspace]);

  const queryLower = search.trim().toLowerCase();

  const filteredClients = useMemo(() => {
    if (!queryLower) return unifiedClients;
    return unifiedClients.filter(
      (c) =>
        c.displayName.toLowerCase().includes(queryLower) ||
        c.email.toLowerCase().includes(queryLower) ||
        c.phone.toLowerCase().includes(queryLower) ||
        c.clientCode.toLowerCase().includes(queryLower) ||
        c.uid.toLowerCase().includes(queryLower)
    );
  }, [unifiedClients, queryLower]);

  const filteredLoans = useMemo(() => {
    return workspace.loans.filter((rec) => {
      if (loanFilter !== 'All' && rec.data.status !== loanFilter) return false;
      if (!queryLower) return true;
      const client = unifiedClients.find(
        (c) => c.uid === rec.data.userId && c.source === rec.source
      );
      return (
        rec.data.applicationNumber.toLowerCase().includes(queryLower) ||
        rec.data.loanType.toLowerCase().includes(queryLower) ||
        rec.data.purpose.toLowerCase().includes(queryLower) ||
        (client?.displayName.toLowerCase().includes(queryLower) ?? false)
      );
    });
  }, [workspace.loans, loanFilter, queryLower, unifiedClients]);

  const filteredPolicies = useMemo(() => {
    if (!queryLower) return workspace.policies;
    return workspace.policies.filter(
      (rec) =>
        rec.data.policyNumber.toLowerCase().includes(queryLower) ||
        rec.data.planName.toLowerCase().includes(queryLower) ||
        rec.data.nomineeName.toLowerCase().includes(queryLower)
    );
  }, [workspace.policies, queryLower]);

  const filteredInquiries = useMemo(() => {
    if (!queryLower) return workspace.inquiries;
    return workspace.inquiries.filter(
      (rec) =>
        rec.data.fullName.toLowerCase().includes(queryLower) ||
        rec.data.phone.toLowerCase().includes(queryLower) ||
        rec.data.message.toLowerCase().includes(queryLower)
    );
  }, [workspace.inquiries, queryLower]);

  // Metrics
  const totalWalletBalance = workspace.wallets.reduce(
    (sum, w) => sum + w.data.balance,
    0
  );
  const totalLoanPortfolio = workspace.loans.reduce(
    (sum, l) => sum + l.data.principalAmount,
    0
  );
  const pendingLoansCount = workspace.loans.filter(
    (l) => l.data.status === 'Under Review'
  ).length;
  const pendingInquiriesCount = workspace.inquiries.filter(
    (i) => (i.data.status || 'Pending') === 'Pending'
  ).length;

  const getClientLabel = (uid: string, source: RecordSource) => {
    const match = unifiedClients.find((c) => c.uid === uid && c.source === source);
    return match ? `${match.displayName} (${match.clientCode})` : uid;
  };

  // One-click Approve Loan + Credit Principal to Client Wallet
  const handleApproveAndCreditWallet = async (
    rec: AdminManagedRecord<LoanApplication>
  ) => {
    const l = rec.data;
    try {
      await adminSaveLoan(l.id, rec.source, {
        loanType: l.loanType,
        purpose: l.purpose,
        principalAmount: l.principalAmount,
        interestRateAnnual: l.interestRateAnnual,
        tenureMonths: l.tenureMonths,
        monthlyEmi: l.monthlyEmi,
        outstandingBalance: l.outstandingBalance,
        paidInstallments: l.paidInstallments,
        status: 'Active',
        nextDueDate: l.nextDueDate,
      });

      const clientRow = unifiedClients.find(
        (c) => c.uid === l.userId && c.source === rec.source
      );
      const nextOtp = clientRow?.wallet?.withdrawalOtp || generateSixDigitOtp();

      await adminSaveWalletAndOtp(l.userId, rec.source, {
        addAmount: l.principalAmount,
        withdrawalOtp: nextOtp,
        otpRequired: clientRow?.wallet?.otpRequired ?? true,
        bankName: clientRow?.dossier?.bankName || clientRow?.wallet?.bankName,
        bankAccountMasked:
          clientRow?.dossier?.bankAccountMasked ||
          clientRow?.wallet?.bankAccountMasked,
        bankIfsc: clientRow?.dossier?.bankIfsc || clientRow?.wallet?.bankIfsc,
        status: 'Active',
        note: `Disbursement credit for ${l.applicationNumber} (${l.loanType})`,
      });

      await fetchWorkspace();
      await onRefreshActiveClient();
      showToast(
        'success',
        `Loan ${l.applicationNumber} activated and ${formatINR(l.principalAmount)} credited to client wallet (OTP: ${nextOtp}).`
      );
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Unable to disburse loan to wallet.'
      );
    }
  };

  const handleDeleteLoan = async (rec: AdminManagedRecord<LoanApplication>) => {
    try {
      await adminRemoveLoan(rec.data.id, rec.source);
      setConfirmDeleteId(null);
      await fetchWorkspace();
      await onRefreshActiveClient();
      showToast('success', `Loan ${rec.data.applicationNumber} deleted.`);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Unable to delete loan.'
      );
    }
  };

  const handleDeletePolicy = async (rec: AdminManagedRecord<InsurancePolicy>) => {
    try {
      await adminRemovePolicy(rec.data.id, rec.source);
      setConfirmDeleteId(null);
      await fetchWorkspace();
      await onRefreshActiveClient();
      showToast('success', `Policy ${rec.data.policyNumber} removed.`);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Unable to delete policy.'
      );
    }
  };

  const handleInquiryStatusChange = async (
    rec: AdminManagedRecord<Inquiry>,
    status: InquiryStatus
  ) => {
    try {
      await adminSaveInquiryStatus(rec.data.id, rec.source, status);
      await fetchWorkspace();
      showToast('success', `Inquiry marked as ${status}.`);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Unable to update inquiry status.'
      );
    }
  };

  const handleDeleteInquiry = async (rec: AdminManagedRecord<Inquiry>) => {
    try {
      await adminRemoveInquiry(rec.data.id, rec.source);
      setConfirmDeleteId(null);
      await fetchWorkspace();
      showToast('success', 'Inquiry deleted.');
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Unable to delete inquiry.'
      );
    }
  };

  // ==================== ADMIN ACCESS GATE ====================
  if (!hasAdminAccess) {
    return (
      <section className="py-12 sm:py-16 bg-[#f4f7fb] min-h-[78vh] flex items-center animate-page-fade">
        <div className="max-w-[560px] w-full mx-auto px-5">
          <div className="bg-white rounded-[24px] border border-[#c5d8e6] shadow-[0_24px_55px_rgba(6,42,78,0.1)] overflow-hidden">
            <div className="bg-[#062a4e] text-white p-7 space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#8ce0df]">
                <ShieldCheck className="w-4 h-4" />
                Bread Finance Admin Command Center
              </div>
              <h1 className="text-2xl font-extrabold">
                Authorized Admin Verification
              </h1>
              <p className="text-xs text-white/80 leading-relaxed">
                Manage all applicant records, KYC dossiers, loan approvals,
                insurance policies, client clearing wallet balances, and
                withdrawal OTPs.
              </p>
            </div>

            <div className="p-7 space-y-5">
              {authError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-[#92400e]"
                >
                  {authError}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleGoogleAdminLogin}
                  disabled={authLoading}
                  className="w-full py-3.5 px-5 rounded-full bg-[#062a4e] hover:bg-[#05223e] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Lock className="w-4 h-4 text-[#8ce0df]" />
                  {authLoading
                    ? 'Verifying Google Admin...'
                    : `Sign in with Google (${ADMIN_EMAIL})`}
                </button>
                <p className="text-[11px] text-[#4b647d] text-center">
                  Use Google Sign-In for full Cloud Firestore database sync across
                  devices.
                </p>
              </div>

              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-[#dce7f0]" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-white px-3 font-semibold text-[#4b647d]">
                    Or open Local Admin Workspace
                  </span>
                </div>
              </div>

              <form onSubmit={handleStaffUnlock} className="space-y-3">
                <div>
                  <label
                    htmlFor="admin-email-gate"
                    className="block text-xs font-bold text-[#062a4e] mb-1"
                  >
                    Authorized Admin Email
                  </label>
                  <input
                    id="admin-email-gate"
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder={ADMIN_EMAIL}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#cbd5e1] text-sm text-[#05223e] focus:outline-none focus:border-[#0f7f8b]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-3 px-5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  Open Admin Panel
                </button>
              </form>

              <button
                type="button"
                onClick={onExitAdmin}
                className="w-full py-2 text-xs font-semibold text-[#4b647d] hover:text-[#062a4e] cursor-pointer"
              >
                Return to Bread Finance Home
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // ==================== AUTHENTICATED ADMIN WORKSPACE ====================
  return (
    <section className="py-8 sm:py-10 bg-[#f4f7fb] min-h-[84vh] animate-page-fade">
      <div className="max-w-[1240px] mx-auto px-5 space-y-6">
        {/* Executive Header */}
        <div className="bg-[#062a4e] text-white rounded-[22px] p-6 sm:p-8 shadow-[0_18px_42px_rgba(6,42,78,0.18)] flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#8ce0df]">
                <ShieldCheck className="w-4 h-4" />
                Admin Command Center
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/10 text-white">
                {isFirebaseAdminUser()
                  ? 'Cloud Firestore + Local Sync Active'
                  : 'Local Database Mode (Sign in with Google for Cloud Sync)'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold">
              Full Client, Loan, Wallet &amp; OTP Control
            </h1>
            <p className="text-xs sm:text-sm text-white/80">
              View and edit all applicant KYC dossiers, credit amounts to client
              clearing wallets, set client withdrawal OTPs, and manage loans &amp;
              policies.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!cloudAdminActive && (
              <button
                type="button"
                onClick={handleGoogleAdminLogin}
                className="px-4 py-2 rounded-full bg-white text-[#062a4e] hover:bg-[#e6f4f6] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-[#0f7f8b]" />
                Connect Google Cloud Admin
              </button>
            )}
            <button
              type="button"
              onClick={fetchWorkspace}
              disabled={loading}
              className="px-4 py-2 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              Refresh All Data
            </button>
            <button
              type="button"
              onClick={handleLockAdmin}
              className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Exit Admin
            </button>
          </div>
        </div>

        {/* Status Toast */}
        {statusBanner && (
          <div
            role="status"
            className={`p-4 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 ${
              statusBanner.type === 'success'
                ? 'bg-[#e6f4f6] border-[#9fd4db] text-[#05223e]'
                : 'bg-red-50 border-red-200 text-[#991b1b]'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0f7f8b]" />
              <span>{statusBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              aria-label="Dismiss notification"
              className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Navigation Tabs + Global Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-[#dce7f0]">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'overview', label: 'Overview', icon: Building2 },
                {
                  id: 'applicants',
                  label: `Clients & Edit All (${unifiedClients.length})`,
                  icon: Users,
                },
                {
                  id: 'loans',
                  label: `Loans (${workspace.loans.length})`,
                  icon: Landmark,
                },
                {
                  id: 'wallets',
                  label: `Wallet & OTP (${unifiedClients.length})`,
                  icon: Wallet,
                },
                {
                  id: 'policies',
                  label: `Policies & EMIs (${workspace.policies.length})`,
                  icon: ShieldCheck,
                },
                {
                  id: 'inquiries',
                  label: `Inquiries (${workspace.inquiries.length})`,
                  icon: MessageSquare,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#062a4e] text-white'
                      : 'bg-[#f4f7fb] text-[#4b647d] hover:bg-[#e6f4f6] hover:text-[#05223e]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="relative min-w-[240px]">
            <Search className="w-4 h-4 text-[#4b647d] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, loan #, OTP..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold text-[#05223e] focus:outline-none focus:border-[#0f7f8b]"
            />
          </div>
        </div>

        {/* ==================== OVERVIEW TAB ==================== */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-[#dce7f0] p-5 space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#4b647d]">
                  Total Registered Clients
                </p>
                <p className="text-3xl font-extrabold text-[#062a4e] tabular-nums">
                  {unifiedClients.length}
                </p>
                <p className="text-xs text-[#0f7f8b] font-semibold">
                  {workspace.dossiers.length} KYC Dossiers submitted
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#dce7f0] p-5 space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#4b647d]">
                  Total Loan Book
                </p>
                <p className="text-3xl font-extrabold text-[#062a4e] tabular-nums">
                  {formatCompactINR(totalLoanPortfolio)}
                </p>
                <p className="text-xs text-amber-700 font-semibold">
                  {pendingLoansCount} Pending approval
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#dce7f0] p-5 space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#4b647d]">
                  Client Clearing Wallets
                </p>
                <p className="text-3xl font-extrabold text-[#0f7f8b] tabular-nums">
                  {formatCompactINR(totalWalletBalance)}
                </p>
                <p className="text-xs text-[#4b647d] font-semibold">
                  {workspace.walletTransactions.length} wallet transactions
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#dce7f0] p-5 space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#4b647d]">
                  Insurance &amp; Inquiries
                </p>
                <p className="text-3xl font-extrabold text-[#062a4e] tabular-nums">
                  {workspace.policies.length}
                </p>
                <p className="text-xs text-[#0f7f8b] font-semibold">
                  {pendingInquiriesCount} Open inquiries
                </p>
              </div>
            </div>

            {/* Quick Action Highlights */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border border-[#dce7f0] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-[#062a4e]">
                    Recent Clients &amp; Wallet Quick Control
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('wallets')}
                    className="text-xs font-bold text-[#0f7f8b] hover:underline cursor-pointer"
                  >
                    Open Wallet &amp; OTP Manager
                  </button>
                </div>

                {unifiedClients.length === 0 ? (
                  <p className="text-sm text-[#4b647d]">
                    No applicants or customers recorded yet. New applications
                    submitted in the Apply flow or Sign In portal appear here
                    immediately.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {unifiedClients.slice(0, 5).map((client) => (
                      <div
                        key={client.key}
                        className="p-3.5 rounded-xl bg-[#f8fbfd] border border-[#dce7f0] flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-bold text-[#05223e]">
                            {client.displayName}
                          </p>
                          <p className="text-xs text-[#4b647d] font-mono-num">
                            {client.clientCode} · Wallet:{' '}
                            <strong className="text-[#062a4e]">
                              {formatINR(client.wallet?.balance ?? 0)}
                            </strong>{' '}
                            · OTP:{' '}
                            <strong className="text-[#0f7f8b]">
                              {client.wallet?.withdrawalOtp || 'Not Set'}
                            </strong>
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setQuickWalletModal({
                                uid: client.uid,
                                source: client.source,
                                clientName: client.displayName,
                                wallet: client.wallet,
                                mode: 'credit',
                              })
                            }
                            className="px-3 py-1.5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            Add Amount
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingClient(client)}
                            className="px-3 py-1.5 rounded-full border border-[#062a4e] text-[#062a4e] hover:bg-[#062a4e] hover:text-white text-xs font-bold cursor-pointer"
                          >
                            Edit All
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-[#dce7f0] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-[#062a4e]">
                    Loan Disbursement Queue
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('loans')}
                    className="text-xs font-bold text-[#0f7f8b] hover:underline cursor-pointer"
                  >
                    View All Loans
                  </button>
                </div>

                {workspace.loans.length === 0 ? (
                  <p className="text-sm text-[#4b647d]">
                    No loan applications queued.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {workspace.loans.slice(0, 5).map((rec) => {
                      const l = rec.data;
                      return (
                        <div
                          key={`${rec.source}:${l.id}`}
                          className="p-3.5 rounded-xl bg-[#f8fbfd] border border-[#dce7f0] flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm font-bold text-[#05223e]">
                              {l.loanType} · {formatINR(l.principalAmount)}
                            </p>
                            <p className="text-xs text-[#4b647d] font-mono-num">
                              {l.applicationNumber} · Status:{' '}
                              <strong className="text-[#062a4e]">
                                {l.status}
                              </strong>
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            {l.status !== 'Active' && l.status !== 'Closed' && (
                              <button
                                type="button"
                                onClick={() => handleApproveAndCreditWallet(rec)}
                                className="px-3 py-1.5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-xs font-bold cursor-pointer"
                              >
                                Approve &amp; Credit Wallet
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setEditingLoan(rec)}
                              className="px-3 py-1.5 rounded-full border border-[#cbd5e1] text-[#05223e] hover:border-[#0f7f8b] text-xs font-bold cursor-pointer"
                            >
                              Edit Loan
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== CLIENTS & EDIT ALL TAB ==================== */}
        {tab === 'applicants' && (
          <div className="bg-white rounded-2xl border border-[#dce7f0] overflow-hidden">
            <div className="p-5 border-b border-[#dce7f0] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#062a4e]">
                  All Clients, KYC Dossiers &amp; Profiles
                </h2>
                <p className="text-xs text-[#4b647d]">
                  Click Inspect &amp; Edit All on any client to view documents
                  and edit every personal, KYC, bank, wallet, and OTP field.
                </p>
              </div>
            </div>

            {filteredClients.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#4b647d]">
                No clients match your search.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#f4f7fb] text-[#4b647d] uppercase text-[11px] font-bold">
                    <tr>
                      <th className="py-3.5 px-4">Client</th>
                      <th className="py-3.5 px-4">Contact</th>
                      <th className="py-3.5 px-4">KYC &amp; Bank</th>
                      <th className="py-3.5 px-4">Wallet Balance</th>
                      <th className="py-3.5 px-4">Withdrawal OTP</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef3f8]">
                    {filteredClients.map((c) => (
                      <tr key={c.key} className="hover:bg-[#f8fbfd]">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-[#05223e]">
                            {c.displayName}
                          </div>
                          <div className="text-xs text-[#4b647d] font-mono-num">
                            {c.clientCode} ·{' '}
                            <span className="uppercase font-bold text-[#0f7f8b]">
                              {c.source}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="text-xs font-semibold text-[#05223e]">
                            {c.email || '—'}
                          </div>
                          <div className="text-xs text-[#4b647d] font-mono-num">
                            {c.phone || '—'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              c.kycStatus === 'Verified'
                                ? 'bg-[#e6f4f6] text-[#0a636d]'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {c.kycStatus}
                          </span>
                          <div className="text-[11px] text-[#4b647d] mt-1">
                            {c.dossier?.bankName || c.wallet?.bankName || 'No Bank'}{' '}
                            · {c.loans.length} loan(s)
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-extrabold text-[#062a4e] tabular-nums">
                          {formatINR(c.wallet?.balance ?? 0)}
                        </td>
                        <td className="py-3.5 px-4 font-mono-num">
                          <span className="px-2.5 py-1 rounded-lg bg-[#f0f9ff] border border-[#bae6fd] text-xs font-extrabold text-[#062a4e]">
                            {c.wallet?.withdrawalOtp || 'NOT SET'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setQuickWalletModal({
                                uid: c.uid,
                                source: c.source,
                                clientName: c.displayName,
                                wallet: c.wallet,
                                mode: 'credit',
                              })
                            }
                            className="px-3 py-1.5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            Wallet / OTP
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingClient(c)}
                            className="px-3 py-1.5 rounded-full bg-[#062a4e] hover:bg-[#05223e] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            Inspect &amp; Edit All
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

        {/* ==================== LOANS MANAGER TAB ==================== */}
        {tab === 'loans' && (
          <div className="bg-white rounded-2xl border border-[#dce7f0] overflow-hidden">
            <div className="p-5 border-b border-[#dce7f0] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#062a4e]">
                  Loans Manager &amp; Instant Wallet Disbursement
                </h2>
                <p className="text-xs text-[#4b647d]">
                  Edit principal, interest, EMI, tenure, status, or approve &amp;
                  credit the principal directly into the client&apos;s wallet.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    'All',
                    'Under Review',
                    'Approved',
                    'Active',
                    'Closed',
                  ] as const
                ).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setLoanFilter(st)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                      loanFilter === st
                        ? 'bg-[#062a4e] text-white'
                        : 'bg-[#f4f7fb] text-[#4b647d] hover:bg-[#e6f4f6]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {filteredLoans.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#4b647d]">
                No loans found for this filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#f4f7fb] text-[#4b647d] uppercase text-[11px] font-bold">
                    <tr>
                      <th className="py-3.5 px-4">Application</th>
                      <th className="py-3.5 px-4">Client</th>
                      <th className="py-3.5 px-4">Principal / EMI</th>
                      <th className="py-3.5 px-4">Outstanding</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef3f8]">
                    {filteredLoans.map((rec) => {
                      const l = rec.data;
                      const delKey = `loan:${rec.source}:${l.id}`;
                      return (
                        <tr key={delKey} className="hover:bg-[#f8fbfd]">
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-[#05223e]">
                              {l.loanType}
                            </div>
                            <div className="text-xs text-[#4b647d] font-mono-num">
                              {l.applicationNumber} · {l.interestRateAnnual}% ·{' '}
                              {l.tenureMonths}m
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-semibold text-[#05223e]">
                            {getClientLabel(l.userId, rec.source)}
                          </td>
                          <td className="py-3.5 px-4 tabular-nums">
                            <div className="font-bold text-[#062a4e]">
                              {formatINR(l.principalAmount)}
                            </div>
                            <div className="text-xs text-[#4b647d]">
                              EMI: {formatINR(l.monthlyEmi)}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 tabular-nums font-bold text-[#05223e]">
                            {formatINR(l.outstandingBalance)}
                            <div className="text-[11px] text-[#4b647d] font-normal">
                              Due: {l.nextDueDate}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                l.status === 'Active'
                                  ? 'bg-[#e6f4f6] text-[#0a636d]'
                                  : l.status === 'Closed'
                                    ? 'bg-slate-100 text-slate-600'
                                    : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {l.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                            {l.status !== 'Active' && l.status !== 'Closed' && (
                              <button
                                type="button"
                                onClick={() => handleApproveAndCreditWallet(rec)}
                                className="px-3 py-1.5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-xs font-bold cursor-pointer"
                              >
                                Approve &amp; Credit
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setEditingLoan(rec)}
                              className="px-3 py-1.5 rounded-full bg-[#062a4e] hover:bg-[#05223e] text-white text-xs font-bold cursor-pointer"
                            >
                              Edit
                            </button>
                            {confirmDeleteId === delKey ? (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLoan(rec)}
                                  className="px-2.5 py-1.5 rounded-full bg-[#dc2626] text-white text-xs font-bold cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1.5 rounded-full bg-slate-200 text-xs font-bold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(delKey)}
                                aria-label="Delete loan"
                                className="p-1.5 rounded-full text-[#dc2626] hover:bg-red-50 cursor-pointer align-middle"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ==================== WALLET & WITHDRAWAL OTP CONTROL TAB ==================== */}
        {tab === 'wallets' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-[#dce7f0] overflow-hidden">
              <div className="p-5 border-b border-[#dce7f0] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-[#062a4e]">
                    Client Clearing Wallets &amp; Withdrawal OTP Control
                  </h2>
                  <p className="text-xs text-[#4b647d]">
                    Add or adjust wallet balances and set each client&apos;s
                    withdrawal verification OTP. Clients must enter this exact
                    OTP to withdraw funds to their bank account.
                  </p>
                </div>
              </div>

              {filteredClients.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#4b647d]">
                  No client wallets available yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-[#f4f7fb] text-[#4b647d] uppercase text-[11px] font-bold">
                      <tr>
                        <th className="py-3.5 px-4">Client</th>
                        <th className="py-3.5 px-4">Available Balance</th>
                        <th className="py-3.5 px-4">Credited / Withdrawn</th>
                        <th className="py-3.5 px-4">Withdrawal OTP</th>
                        <th className="py-3.5 px-4">Wallet Status</th>
                        <th className="py-3.5 px-4 text-right">Wallet Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef3f8]">
                      {filteredClients.map((c) => {
                        const w = c.wallet;
                        return (
                          <tr key={c.key} className="hover:bg-[#f8fbfd]">
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-[#05223e]">
                                {c.displayName}
                              </div>
                              <div className="text-xs text-[#4b647d] font-mono-num">
                                {c.clientCode} ·{' '}
                                {w?.bankName ||
                                  c.dossier?.bankName ||
                                  'Bank Pending'}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-extrabold text-base text-[#062a4e] tabular-nums">
                              {formatINR(w?.balance ?? 0)}
                            </td>
                            <td className="py-3.5 px-4 text-xs tabular-nums text-[#4b647d]">
                              <div>In: {formatINR(w?.totalCredited ?? 0)}</div>
                              <div>Out: {formatINR(w?.totalWithdrawn ?? 0)}</div>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="inline-flex items-center gap-2">
                                <span className="px-3 py-1 rounded-lg bg-[#e6f4f6] border border-[#9fd4db] font-mono-num font-extrabold text-sm text-[#062a4e]">
                                  {w?.withdrawalOtp || 'NOT SET'}
                                </span>
                                <span className="text-[11px] font-semibold text-[#4b647d]">
                                  {w?.otpRequired ?? true
                                    ? 'OTP Required'
                                    : 'OTP Bypass'}
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                  (w?.status ?? 'Active') === 'Active'
                                    ? 'bg-[#e6f4f6] text-[#0a636d]'
                                    : 'bg-red-50 text-[#991b1b]'
                                }`}
                              >
                                {w?.status ?? 'Active'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  setQuickWalletModal({
                                    uid: c.uid,
                                    source: c.source,
                                    clientName: c.displayName,
                                    wallet: w,
                                    mode: 'credit',
                                  })
                                }
                                className="px-3 py-1.5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                Add Money
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setQuickWalletModal({
                                    uid: c.uid,
                                    source: c.source,
                                    clientName: c.displayName,
                                    wallet: w,
                                    mode: 'otp',
                                  })
                                }
                                className="px-3 py-1.5 rounded-full bg-[#062a4e] hover:bg-[#05223e] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <KeyRound className="w-3 h-3" />
                                Set OTP
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Wallet Audit Log */}
            <div className="bg-white rounded-2xl border border-[#dce7f0] overflow-hidden">
              <div className="p-5 border-b border-[#dce7f0]">
                <h3 className="text-base font-extrabold text-[#062a4e]">
                  Wallet Credit &amp; Withdrawal Audit Log (
                  {workspace.walletTransactions.length})
                </h3>
              </div>
              {workspace.walletTransactions.length === 0 ? (
                <div className="p-6 text-sm text-[#4b647d] text-center">
                  No wallet credits or withdrawals recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-[#f4f7fb] text-[#4b647d] uppercase text-[11px] font-bold">
                      <tr>
                        <th className="py-3 px-4">Reference</th>
                        <th className="py-3 px-4">Client</th>
                        <th className="py-3 px-4">Type</th>
                        <th className="py-3 px-4">Amount</th>
                        <th className="py-3 px-4">OTP Verified</th>
                        <th className="py-3 px-4">Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef3f8]">
                      {workspace.walletTransactions.map((rec) => {
                        const tx = rec.data;
                        const isCredit = tx.type === 'Credit';
                        return (
                          <tr
                            key={`${rec.source}:${tx.id}`}
                            className="hover:bg-[#f8fbfd]"
                          >
                            <td className="py-3 px-4 font-mono-num font-bold text-[#05223e]">
                              {tx.txReference}
                            </td>
                            <td className="py-3 px-4 text-xs font-semibold text-[#05223e]">
                              {getClientLabel(tx.userId, rec.source)}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                  isCredit
                                    ? 'bg-[#e6f4f6] text-[#0a636d]'
                                    : 'bg-amber-50 text-amber-800'
                                }`}
                              >
                                {isCredit ? (
                                  <ArrowDownLeft className="w-3 h-3" />
                                ) : (
                                  <ArrowUpRight className="w-3 h-3" />
                                )}
                                {tx.type}
                              </span>
                            </td>
                            <td
                              className={`py-3 px-4 font-extrabold tabular-nums ${
                                isCredit ? 'text-[#0a636d]' : 'text-[#062a4e]'
                              }`}
                            >
                              {isCredit ? '+' : '-'}
                              {formatINR(tx.amount)}
                            </td>
                            <td className="py-3 px-4 font-mono-num text-xs text-[#05223e]">
                              {tx.otpUsed || '—'}
                            </td>
                            <td className="py-3 px-4 text-xs text-[#4b647d]">
                              {tx.note}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== POLICIES & REPAYMENTS TAB ==================== */}
        {tab === 'policies' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-[#dce7f0] overflow-hidden">
              <div className="p-5 border-b border-[#dce7f0]">
                <h2 className="text-lg font-extrabold text-[#062a4e]">
                  Insurance Policies ({filteredPolicies.length})
                </h2>
              </div>
              {filteredPolicies.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#4b647d]">
                  No insurance policies found.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-[#f4f7fb] text-[#4b647d] uppercase text-[11px] font-bold">
                      <tr>
                        <th className="py-3 px-4">Policy #</th>
                        <th className="py-3 px-4">Client</th>
                        <th className="py-3 px-4">Plan &amp; Nominee</th>
                        <th className="py-3 px-4">Cover / Premium</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef3f8]">
                      {filteredPolicies.map((rec) => {
                        const p = rec.data;
                        const delKey = `policy:${rec.source}:${p.id}`;
                        return (
                          <tr key={delKey} className="hover:bg-[#f8fbfd]">
                            <td className="py-3 px-4 font-mono-num font-bold text-[#05223e]">
                              {p.policyNumber}
                            </td>
                            <td className="py-3 px-4 text-xs font-semibold text-[#05223e]">
                              {getClientLabel(p.userId, rec.source)}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-bold text-[#05223e]">
                                {p.planName}
                              </div>
                              <div className="text-xs text-[#4b647d]">
                                {p.coverageCategory} · Nominee: {p.nomineeName}
                              </div>
                            </td>
                            <td className="py-3 px-4 tabular-nums">
                              <div className="font-bold text-[#062a4e]">
                                {formatINR(p.sumInsured)}
                              </div>
                              <div className="text-xs text-[#4b647d]">
                                {formatINR(p.annualPremium)}/yr
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                  p.status === 'Active'
                                    ? 'bg-[#e6f4f6] text-[#0a636d]'
                                    : p.status === 'Pending'
                                      ? 'bg-amber-50 text-amber-800'
                                      : 'bg-red-50 text-[#991b1b]'
                                }`}
                              >
                                {p.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setEditingPolicy(rec)}
                                className="px-3 py-1.5 rounded-full bg-[#062a4e] text-white text-xs font-bold cursor-pointer"
                              >
                                Edit
                              </button>
                              {confirmDeleteId === delKey ? (
                                <span className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePolicy(rec)}
                                    className="px-2.5 py-1.5 rounded-full bg-[#dc2626] text-white text-xs font-bold cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1.5 rounded-full bg-slate-200 text-xs font-bold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(delKey)}
                                  aria-label="Delete policy"
                                  className="p-1.5 rounded-full text-[#dc2626] hover:bg-red-50 cursor-pointer align-middle"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* All Repayments */}
            <div className="bg-white rounded-2xl border border-[#dce7f0] overflow-hidden">
              <div className="p-5 border-b border-[#dce7f0]">
                <h3 className="text-base font-extrabold text-[#062a4e]">
                  EMI Repayment Ledger ({workspace.repayments.length})
                </h3>
              </div>
              {workspace.repayments.length === 0 ? (
                <div className="p-6 text-center text-sm text-[#4b647d]">
                  No EMI repayments recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-[#f4f7fb] text-[#4b647d] uppercase text-[11px] font-bold">
                      <tr>
                        <th className="py-3 px-4">Reference</th>
                        <th className="py-3 px-4">Client</th>
                        <th className="py-3 px-4">Loan #</th>
                        <th className="py-3 px-4">Amount</th>
                        <th className="py-3 px-4">Method</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef3f8]">
                      {workspace.repayments.map((rec) => {
                        const r = rec.data;
                        return (
                          <tr
                            key={`${rec.source}:${r.id}`}
                            className="hover:bg-[#f8fbfd]"
                          >
                            <td className="py-3 px-4 font-mono-num font-bold text-[#05223e]">
                              {r.referenceCode}
                            </td>
                            <td className="py-3 px-4 text-xs font-semibold text-[#05223e]">
                              {getClientLabel(r.userId, rec.source)}
                            </td>
                            <td className="py-3 px-4 font-mono-num text-xs text-[#4b647d]">
                              {r.applicationNumber}
                            </td>
                            <td className="py-3 px-4 font-bold text-[#0f7f8b] tabular-nums">
                              {formatINR(r.amountPaid)}
                            </td>
                            <td className="py-3 px-4 text-xs font-semibold text-[#05223e]">
                              {r.paymentMethod}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== INQUIRIES TAB ==================== */}
        {tab === 'inquiries' && (
          <div className="bg-white rounded-2xl border border-[#dce7f0] overflow-hidden">
            <div className="p-5 border-b border-[#dce7f0]">
              <h2 className="text-lg font-extrabold text-[#062a4e]">
                Callback Requests &amp; Customer Inquiries (
                {filteredInquiries.length})
              </h2>
            </div>
            {filteredInquiries.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#4b647d]">
                No callback requests submitted yet.
              </div>
            ) : (
              <div className="divide-y divide-[#eef3f8]">
                {filteredInquiries.map((rec) => {
                  const inq = rec.data;
                  const status = inq.status || 'Pending';
                  const delKey = `inq:${rec.source}:${inq.id}`;
                  return (
                    <div
                      key={delKey}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#f8fbfd]"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[#05223e]">
                            {inq.fullName}
                          </span>
                          <span className="text-xs font-mono-num text-[#0f7f8b] font-bold">
                            {inq.phone}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#f0f9ff] text-[#062a4e]">
                            {inq.productInterest}
                          </span>
                        </div>
                        <p className="text-xs text-[#4b647d]">{inq.message}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          aria-label={`Status for ${inq.fullName}`}
                          value={status}
                          onChange={(e) =>
                            handleInquiryStatusChange(
                              rec,
                              e.target.value as InquiryStatus
                            )
                          }
                          className="px-3 py-1.5 rounded-xl border border-[#cbd5e1] text-xs font-bold text-[#05223e] bg-white focus:outline-none focus:border-[#0f7f8b]"
                        >
                          <option value="Pending">Pending</option>
                          <option value="Contacted">Contacted</option>
                          <option value="Resolved">Resolved</option>
                        </select>

                        {confirmDeleteId === delKey ? (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteInquiry(rec)}
                              className="px-2.5 py-1.5 rounded-full bg-[#dc2626] text-white text-xs font-bold cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 rounded-full bg-slate-200 text-xs font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(delKey)}
                            aria-label="Delete inquiry"
                            className="p-2 rounded-full text-[#dc2626] hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ==================== MODAL 1: INSPECT & EDIT ALL CLIENT MASTER ==================== */}
      {editingClient && (
        <ClientMasterEditorModal
          client={editingClient}
          onClose={() => setEditingClient(null)}
          onZoomDoc={(label, doc) => setZoomedDoc({ label, doc })}
          onSaved={async (msg) => {
            setEditingClient(null);
            await fetchWorkspace();
            await onRefreshActiveClient();
            showToast('success', msg);
          }}
          onError={(msg) => showToast('error', msg)}
        />
      )}

      {/* ==================== MODAL 2: QUICK WALLET CREDIT & OTP ==================== */}
      {quickWalletModal && (
        <QuickWalletOtpModal
          data={quickWalletModal}
          onClose={() => setQuickWalletModal(null)}
          onSaved={async (msg) => {
            setQuickWalletModal(null);
            await fetchWorkspace();
            await onRefreshActiveClient();
            showToast('success', msg);
          }}
          onError={(msg) => showToast('error', msg)}
        />
      )}

      {/* ==================== MODAL 3: EDIT LOAN ==================== */}
      {editingLoan && (
        <LoanEditorModal
          record={editingLoan}
          onClose={() => setEditingLoan(null)}
          onSaved={async (msg) => {
            setEditingLoan(null);
            await fetchWorkspace();
            await onRefreshActiveClient();
            showToast('success', msg);
          }}
          onError={(msg) => showToast('error', msg)}
        />
      )}

      {/* ==================== MODAL 4: EDIT POLICY ==================== */}
      {editingPolicy && (
        <PolicyEditorModal
          record={editingPolicy}
          onClose={() => setEditingPolicy(null)}
          onSaved={async (msg) => {
            setEditingPolicy(null);
            await fetchWorkspace();
            await onRefreshActiveClient();
            showToast('success', msg);
          }}
          onError={(msg) => showToast('error', msg)}
        />
      )}

      {/* ==================== MODAL 5: KYC DOCUMENT LIGHTBOX ==================== */}
      {zoomedDoc && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-[720px] w-full overflow-hidden shadow-2xl">
            <div className="bg-[#062a4e] text-white px-5 py-3.5 flex items-center justify-between">
              <div>
                <p className="text-sm font-extrabold">{zoomedDoc.label}</p>
                <p className="text-xs text-white/75">{zoomedDoc.doc.fileName}</p>
              </div>
              <button
                type="button"
                onClick={() => setZoomedDoc(null)}
                className="p-1.5 rounded-full hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 bg-[#f4f7fb] flex items-center justify-center max-h-[75vh] overflow-auto">
              {zoomedDoc.doc.isPdf ? (
                <div className="text-center space-y-3 p-6">
                  <FileText className="w-12 h-12 text-[#0f7f8b] mx-auto" />
                  <p className="text-sm font-bold text-[#05223e]">
                    PDF Document: {zoomedDoc.doc.fileName}
                  </p>
                  <a
                    href={zoomedDoc.doc.dataUrl}
                    download={zoomedDoc.doc.fileName}
                    className="inline-flex px-5 py-2.5 rounded-full bg-[#0f7f8b] text-white text-xs font-bold"
                  >
                    Download PDF
                  </a>
                </div>
              ) : (
                <img
                  src={zoomedDoc.doc.dataUrl}
                  alt={zoomedDoc.label}
                  className="max-h-[66vh] w-auto rounded-xl border border-[#dce7f0]"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

// ==================== SUB-MODAL: CLIENT MASTER EDITOR (PROFILE + DOSSIER + WALLET + OTP) ====================

function ClientMasterEditorModal({
  client,
  onClose,
  onZoomDoc,
  onSaved,
  onError,
}: {
  client: UnifiedClientRow;
  onClose: () => void;
  onZoomDoc: (label: string, doc: UploadedDocPreview) => void;
  onSaved: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}) {
  const [saving, setSaving] = useState(false);

  // Profile fields
  const [fullName, setFullName] = useState(
    client.profile?.fullName || client.dossier?.fullName || client.displayName
  );
  const [email, setEmail] = useState(
    client.profile?.email || client.dossier?.email || client.email
  );
  const [phone, setPhone] = useState(
    client.profile?.phone || client.dossier?.phone || client.phone
  );
  const [city, setCity] = useState(client.profile?.city || '');
  const [employmentType, setEmploymentType] = useState<EmploymentType>(
    client.profile?.employmentType || 'Salaried'
  );
  const [monthlyIncome, setMonthlyIncome] = useState(
    String(client.profile?.monthlyIncome ?? 50000)
  );
  const [kycStatus, setKycStatus] = useState<KycStatus>(client.kycStatus);

  // Dossier fields
  const [clientCode, setClientCode] = useState(
    client.dossier?.clientCode || client.clientCode
  );
  const [dob, setDob] = useState(client.dossier?.dob || '');
  const [address, setAddress] = useState(client.dossier?.address || '');
  const [aadhaarMasked, setAadhaarMasked] = useState(
    client.dossier?.aadhaarMasked || ''
  );
  const [panNumber, setPanNumber] = useState(
    client.dossier?.panNumber || client.profile?.panMasked || ''
  );
  const [bankName, setBankName] = useState(
    client.dossier?.bankName || client.wallet?.bankName || ''
  );
  const [bankAccountMasked, setBankAccountMasked] = useState(
    client.dossier?.bankAccountMasked || client.wallet?.bankAccountMasked || ''
  );
  const [bankIfsc, setBankIfsc] = useState(
    client.dossier?.bankIfsc || client.wallet?.bankIfsc || ''
  );
  const [nomineeName, setNomineeName] = useState(
    client.dossier?.nomineeName || ''
  );
  const [nomineePhone, setNomineePhone] = useState(
    client.dossier?.nomineePhone || ''
  );

  // Wallet & OTP fields
  const [addAmount, setAddAmount] = useState('0');
  const [exactBalance, setExactBalance] = useState(
    String(client.wallet?.balance ?? 0)
  );
  const [useExactBalance, setUseExactBalance] = useState(false);
  const [withdrawalOtp, setWithdrawalOtp] = useState(
    client.wallet?.withdrawalOtp || ''
  );
  const [otpRequired, setOtpRequired] = useState(
    client.wallet?.otpRequired ?? true
  );
  const [walletStatus, setWalletStatus] = useState<WalletStatus>(
    client.wallet?.status || 'Active'
  );
  const [creditNote, setCreditNote] = useState(
    'Admin verification & wallet adjustment'
  );

  const docsList: { label: string; doc?: UploadedDocPreview }[] = [
    { label: 'Client Aadhaar Front', doc: client.dossier?.documents?.clientAadhaarFront },
    { label: 'Client Aadhaar Back', doc: client.dossier?.documents?.clientAadhaarBack },
    { label: 'Client PAN Card', doc: client.dossier?.documents?.clientPanDoc },
    { label: 'Nominee Aadhaar', doc: client.dossier?.documents?.nomineeAadhaarFront },
    { label: 'Client Live Selfie', doc: client.dossier?.documents?.faceVerification },
  ];

  const handleSaveAll = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminSaveCustomer(client.uid, client.source, {
        fullName,
        email,
        phone,
        city,
        employmentType,
        monthlyIncome: Number(monthlyIncome) || 0,
        panMasked: panNumber,
        kycStatus,
      });

      await adminSaveDossier(client.uid, client.source, {
        userId: client.uid,
        clientCode,
        fullName,
        email,
        phone,
        dob,
        address,
        aadhaarMasked,
        panNumber,
        bankName,
        bankAccountMasked,
        bankIfsc,
        nomineeName,
        nomineePhone,
        attachedDocsSummary: client.dossier?.attachedDocsSummary || [],
        documents: client.dossier?.documents || {},
        submittedAtIso:
          client.dossier?.submittedAtIso || new Date().toISOString(),
      });

      await adminSaveWalletAndOtp(client.uid, client.source, {
        ...(useExactBalance
          ? { exactBalance: Math.max(0, Number(exactBalance) || 0) }
          : { addAmount: Math.max(0, Number(addAmount) || 0) }),
        withdrawalOtp: withdrawalOtp.trim(),
        otpRequired,
        bankName,
        bankAccountMasked,
        bankIfsc,
        status: walletStatus,
        note: creditNote,
      });

      await onSaved(`All details, KYC dossier, wallet & OTP updated for ${fullName}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save client changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[100] bg-[#062a4e]/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-[24px] max-w-[920px] w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-[#c5d8e6]">
        <div className="bg-[#062a4e] text-white px-6 py-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#8ce0df]">
              Client Master Editor ({client.source})
            </p>
            <h3 className="text-lg font-extrabold">
              {client.displayName} · {clientCode}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSaveAll} className="p-6 overflow-y-auto space-y-6">
          {/* Section 1: Identity & KYC */}
          <div className="space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0f7f8b] flex items-center gap-1.5">
              <UserCheck className="w-4 h-4" />
              Identity, Employment &amp; KYC Status
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  Phone
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  Client Code
                </label>
                <input
                  type="text"
                  value={clientCode}
                  onChange={(e) => setClientCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  City
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  Date of Birth
                </label>
                <input
                  type="text"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  placeholder="YYYY-MM-DD"
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  Employment
                </label>
                <select
                  value={employmentType}
                  onChange={(e) =>
                    setEmploymentType(e.target.value as EmploymentType)
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold bg-white"
                >
                  <option value="Salaried">Salaried</option>
                  <option value="Self-Employed">Self-Employed</option>
                  <option value="Business Owner">Business Owner</option>
                  <option value="Professional">Professional</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  Monthly Income (INR)
                </label>
                <input
                  type="number"
                  value={monthlyIncome}
                  onChange={(e) => setMonthlyIncome(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  KYC Verification Status
                </label>
                <select
                  value={kycStatus}
                  onChange={(e) => setKycStatus(e.target.value as KycStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-bold bg-white"
                >
                  <option value="Pending">Pending</option>
                  <option value="Verified">Verified</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-1">
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  Aadhaar Number / Masked
                </label>
                <input
                  type="text"
                  value={aadhaarMasked}
                  onChange={(e) => setAadhaarMasked(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold font-mono-num"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  PAN Number
                </label>
                <input
                  type="text"
                  value={panNumber}
                  onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold font-mono-num"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  Residential Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Bank & Nominee */}
          <div className="space-y-3 pt-4 border-t border-[#dce7f0]">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0f7f8b] flex items-center gap-1.5">
              <CreditCard className="w-4 h-4" />
              Disbursement Bank Account &amp; Nominee
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  Bank Name
                </label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  Account Number
                </label>
                <input
                  type="text"
                  value={bankAccountMasked}
                  onChange={(e) => setBankAccountMasked(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  IFSC Code
                </label>
                <input
                  type="text"
                  value={bankIfsc}
                  onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  Nominee Name
                </label>
                <input
                  type="text"
                  value={nomineeName}
                  onChange={(e) => setNomineeName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  Nominee Phone
                </label>
                <input
                  type="text"
                  value={nomineePhone}
                  onChange={(e) => setNomineePhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold font-mono-num"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Clearing Wallet Credit & Withdrawal OTP */}
          <div className="space-y-3 p-4 rounded-2xl bg-[#f0f9ff] border border-[#bae6fd]">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#062a4e] flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-[#0f7f8b]" />
              Client Wallet Balance &amp; Withdrawal OTP Settings (Current:{' '}
              {formatINR(client.wallet?.balance ?? 0)})
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-[#062a4e]">
                    {useExactBalance ? 'Set Exact Balance' : '+ Add Amount to Wallet'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setUseExactBalance((prev) => !prev)}
                    className="text-[10px] font-bold text-[#0f7f8b] underline cursor-pointer"
                  >
                    {useExactBalance ? 'Switch to Add' : 'Set Exact'}
                  </button>
                </div>
                {useExactBalance ? (
                  <input
                    type="number"
                    min={0}
                    value={exactBalance}
                    onChange={(e) => setExactBalance(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold font-mono-num"
                  />
                ) : (
                  <input
                    type="number"
                    min={0}
                    value={addAmount}
                    onChange={(e) => setAddAmount(e.target.value)}
                    placeholder="e.g. 50000"
                    className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold font-mono-num"
                  />
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-[#062a4e]">
                    Withdrawal OTP Code
                  </label>
                  <button
                    type="button"
                    onClick={() => setWithdrawalOtp(generateSixDigitOtp())}
                    className="text-[10px] font-bold text-[#0f7f8b] underline cursor-pointer"
                  >
                    Generate 6-Digit OTP
                  </button>
                </div>
                <input
                  type="text"
                  value={withdrawalOtp}
                  onChange={(e) => setWithdrawalOtp(e.target.value)}
                  placeholder="e.g. 482910"
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-extrabold font-mono-num text-[#062a4e]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                  Wallet Status
                </label>
                <select
                  value={walletStatus}
                  onChange={(e) => setWalletStatus(e.target.value as WalletStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold"
                >
                  <option value="Active">Active</option>
                  <option value="Hold">Hold</option>
                  <option value="Frozen">Frozen</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <input
                type="text"
                value={creditNote}
                onChange={(e) => setCreditNote(e.target.value)}
                placeholder="Transaction note for credit"
                className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-semibold"
              />
              <label className="inline-flex items-center gap-2 text-xs font-bold text-[#05223e] cursor-pointer">
                <input
                  type="checkbox"
                  checked={otpRequired}
                  onChange={(e) => setOtpRequired(e.target.checked)}
                  className="w-4 h-4 accent-[#0f7f8b]"
                />
                Require this OTP when client submits bank withdrawal
              </label>
            </div>
          </div>

          {/* Section 4: Uploaded KYC & Selfie Preview */}
          <div className="space-y-3 pt-4 border-t border-[#dce7f0]">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0f7f8b] flex items-center gap-1.5">
              <Eye className="w-4 h-4" />
              Uploaded KYC Documents &amp; Client Selfie
            </h4>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {docsList.map((item) => (
                <div
                  key={item.label}
                  className="p-2.5 rounded-xl border border-[#dce7f0] bg-[#f8fbfd] space-y-1.5 text-center"
                >
                  <p className="text-[11px] font-bold text-[#062a4e] truncate">
                    {item.label}
                  </p>
                  {item.doc ? (
                    <button
                      type="button"
                      onClick={() => item.doc && onZoomDoc(item.label, item.doc)}
                      className="w-full cursor-pointer group"
                    >
                      {item.doc.isPdf ? (
                        <div className="h-20 rounded-lg bg-[#e6f4f6] flex flex-col items-center justify-center text-[#0a636d]">
                          <FileText className="w-6 h-6" />
                          <span className="text-[10px] font-bold mt-1">
                            View PDF
                          </span>
                        </div>
                      ) : (
                        <img
                          src={item.doc.dataUrl}
                          alt={item.label}
                          className="w-full h-20 object-cover rounded-lg border border-[#cbd5e1] group-hover:opacity-90"
                        />
                      )}
                      <span className="block text-[10px] text-[#0f7f8b] font-semibold mt-1 truncate">
                        Inspect
                      </span>
                    </button>
                  ) : (
                    <div className="h-20 rounded-lg bg-white border border-dashed border-[#cbd5e1] flex items-center justify-center text-[10px] text-[#4b647d]">
                      No preview
                    </div>
                  )}
                </div>
              ))}
            </div>

            {client.dossier?.attachedDocsSummary &&
              client.dossier.attachedDocsSummary.length > 0 && (
                <div className="text-[11px] text-[#4b647d] bg-[#f8fbfd] px-3 py-2 rounded-xl border border-[#dce7f0]">
                  Cloud record attachments:{' '}
                  {client.dossier.attachedDocsSummary.join(' · ')}
                </div>
              )}
          </div>

          <div className="pt-3 border-t border-[#dce7f0] flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-full border border-[#cbd5e1] text-xs font-bold text-[#4b647d] hover:text-[#05223e] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <BadgeCheck className="w-4 h-4" />
              {saving ? 'Saving All Changes...' : 'Save All Client & Wallet Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ==================== SUB-MODAL: QUICK WALLET CREDIT & OTP ====================

function QuickWalletOtpModal({
  data,
  onClose,
  onSaved,
  onError,
}: {
  data: {
    uid: string;
    source: RecordSource;
    clientName: string;
    wallet: ClientWallet | null;
    mode: 'credit' | 'otp';
  };
  onClose: () => void;
  onSaved: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}) {
  const [addAmount, setAddAmount] = useState(
    data.mode === 'credit' ? '25000' : '0'
  );
  const [exactMode, setExactMode] = useState(false);
  const [exactBalance, setExactBalance] = useState(
    String(data.wallet?.balance ?? 0)
  );
  const [withdrawalOtp, setWithdrawalOtp] = useState(
    data.wallet?.withdrawalOtp || generateSixDigitOtp()
  );
  const [otpRequired, setOtpRequired] = useState(
    data.wallet?.otpRequired ?? true
  );
  const [status, setStatus] = useState<WalletStatus>(
    data.wallet?.status || 'Active'
  );
  const [note, setNote] = useState('Loan / Settlement Credit by Admin');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminSaveWalletAndOtp(data.uid, data.source, {
        ...(exactMode
          ? { exactBalance: Math.max(0, Number(exactBalance) || 0) }
          : { addAmount: Math.max(0, Number(addAmount) || 0) }),
        withdrawalOtp: withdrawalOtp.trim(),
        otpRequired,
        status,
        note,
      });
      await onSaved(
        `Wallet & Withdrawal OTP (${withdrawalOtp.trim()}) saved for ${data.clientName}.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update wallet.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[105] bg-[#062a4e]/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-[22px] max-w-[460px] w-full overflow-hidden shadow-2xl border border-[#c5d8e6]">
        <div className="bg-[#062a4e] text-white px-6 py-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#8ce0df]">
              Wallet &amp; Withdrawal OTP Control
            </p>
            <h3 className="text-base font-extrabold">{data.clientName}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="p-3.5 rounded-xl bg-[#f0f9ff] border border-[#bae6fd] flex items-center justify-between">
            <span className="text-xs font-bold text-[#4b647d]">
              Current Wallet Balance
            </span>
            <span className="text-lg font-extrabold text-[#062a4e] tabular-nums">
              {formatINR(data.wallet?.balance ?? 0)}
            </span>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-[#062a4e]">
                {exactMode
                  ? 'Set Exact Wallet Balance (INR)'
                  : 'Add Amount to Wallet (INR)'}
              </label>
              <button
                type="button"
                onClick={() => setExactMode((prev) => !prev)}
                className="text-[11px] font-bold text-[#0f7f8b] underline cursor-pointer"
              >
                {exactMode ? 'Add Amount Instead' : 'Set Exact Balance'}
              </button>
            </div>
            {exactMode ? (
              <input
                type="number"
                min={0}
                value={exactBalance}
                onChange={(e) => setExactBalance(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#cbd5e1] text-sm font-bold font-mono-num"
              />
            ) : (
              <div className="space-y-2">
                <input
                  type="number"
                  min={0}
                  value={addAmount}
                  onChange={(e) => setAddAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#cbd5e1] text-sm font-bold font-mono-num"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[10000, 25000, 50000, 100000, 500000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setAddAmount(String(amt))}
                      className="px-2.5 py-1 rounded-full bg-[#f4f7fb] hover:bg-[#e6f4f6] text-[11px] font-bold text-[#062a4e] cursor-pointer"
                    >
                      +{formatCompactINR(amt)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-[#062a4e]">
                Client Withdrawal Verification OTP
              </label>
              <button
                type="button"
                onClick={() => setWithdrawalOtp(generateSixDigitOtp())}
                className="text-[11px] font-bold text-[#0f7f8b] underline cursor-pointer"
              >
                Generate Random OTP
              </button>
            </div>
            <input
              type="text"
              value={withdrawalOtp}
              onChange={(e) => setWithdrawalOtp(e.target.value)}
              placeholder="Enter 4-8 digit OTP"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#cbd5e1] text-base font-extrabold font-mono-num tracking-widest text-[#062a4e]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs font-bold text-[#062a4e] mb-1">
                Wallet Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as WalletStatus)}
                className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-bold bg-white"
              >
                <option value="Active">Active</option>
                <option value="Hold">Hold</option>
                <option value="Frozen">Frozen</option>
              </select>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#05223e] pt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={otpRequired}
                onChange={(e) => setOtpRequired(e.target.checked)}
                className="w-4 h-4 accent-[#0f7f8b]"
              />
              Enforce OTP check
            </label>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#062a4e] mb-1">
              Ledger Note
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-[#cbd5e1] text-xs font-bold text-[#4b647d] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              {saving ? 'Updating...' : 'Update Wallet & OTP'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ==================== SUB-MODAL: EDIT LOAN ====================

function LoanEditorModal({
  record,
  onClose,
  onSaved,
  onError,
}: {
  record: AdminManagedRecord<LoanApplication>;
  onClose: () => void;
  onSaved: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}) {
  const l = record.data;
  const [loanType, setLoanType] = useState<LoanType>(l.loanType);
  const [purpose, setPurpose] = useState(l.purpose);
  const [principalAmount, setPrincipalAmount] = useState(
    String(l.principalAmount)
  );
  const [interestRateAnnual, setInterestRateAnnual] = useState(
    String(l.interestRateAnnual)
  );
  const [tenureMonths, setTenureMonths] = useState(String(l.tenureMonths));
  const [monthlyEmi, setMonthlyEmi] = useState(String(l.monthlyEmi));
  const [outstandingBalance, setOutstandingBalance] = useState(
    String(l.outstandingBalance)
  );
  const [paidInstallments, setPaidInstallments] = useState(
    String(l.paidInstallments)
  );
  const [status, setStatus] = useState<LoanStatus>(l.status);
  const [nextDueDate, setNextDueDate] = useState(l.nextDueDate);
  const [saving, setSaving] = useState(false);

  const handleRecalc = () => {
    const emi = calculateMonthlyEmi(
      Number(principalAmount) || 100000,
      Number(interestRateAnnual) || 11.49,
      Number(tenureMonths) || 24
    );
    setMonthlyEmi(String(emi));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminSaveLoan(l.id, record.source, {
        loanType,
        purpose,
        principalAmount: Number(principalAmount) || l.principalAmount,
        interestRateAnnual: Number(interestRateAnnual) || l.interestRateAnnual,
        tenureMonths: Number(tenureMonths) || l.tenureMonths,
        monthlyEmi: Number(monthlyEmi) || l.monthlyEmi,
        outstandingBalance: Math.max(0, Number(outstandingBalance) || 0),
        paidInstallments: Math.max(0, Number(paidInstallments) || 0),
        status,
        nextDueDate,
      });
      await onSaved(`Loan ${l.applicationNumber} updated.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save loan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[105] bg-[#062a4e]/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-[22px] max-w-[540px] w-full overflow-hidden shadow-2xl border border-[#c5d8e6]">
        <div className="bg-[#062a4e] text-white px-6 py-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#8ce0df]">
              Edit Loan Record
            </p>
            <h3 className="text-base font-extrabold">{l.applicationNumber}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                Loan Type
              </label>
              <select
                value={loanType}
                onChange={(e) => setLoanType(e.target.value as LoanType)}
                className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-bold bg-white"
              >
                <option value="Personal Loan">Personal Loan</option>
                <option value="Business Loan">Business Loan</option>
                <option value="Working Capital">Working Capital</option>
                <option value="Medical & Emergency">Medical &amp; Emergency</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as LoanStatus)}
                className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-bold bg-white"
              >
                <option value="Under Review">Under Review</option>
                <option value="Approved">Approved</option>
                <option value="Active">Active</option>
                <option value="Closed">Closed</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
              Purpose
            </label>
            <input
              type="text"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                Principal (INR)
              </label>
              <input
                type="number"
                value={principalAmount}
                onChange={(e) => setPrincipalAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-bold font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                Rate (% p.a.)
              </label>
              <input
                type="number"
                step="0.01"
                value={interestRateAnnual}
                onChange={(e) => setInterestRateAnnual(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-bold font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                Tenure (Months)
              </label>
              <input
                type="number"
                value={tenureMonths}
                onChange={(e) => setTenureMonths(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-bold font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-[#062a4e]">
                  Monthly EMI
                </label>
                <button
                  type="button"
                  onClick={handleRecalc}
                  className="text-[10px] font-bold text-[#0f7f8b] underline cursor-pointer"
                >
                  Recalculate
                </button>
              </div>
              <input
                type="number"
                value={monthlyEmi}
                onChange={(e) => setMonthlyEmi(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-bold font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                Outstanding Balance
              </label>
              <input
                type="number"
                value={outstandingBalance}
                onChange={(e) => setOutstandingBalance(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-bold font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                Paid Installments
              </label>
              <input
                type="number"
                value={paidInstallments}
                onChange={(e) => setPaidInstallments(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-bold font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                Next Due Date
              </label>
              <input
                type="text"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-[#cbd5e1] text-xs font-bold text-[#4b647d] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Loan Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ==================== SUB-MODAL: EDIT POLICY ====================

function PolicyEditorModal({
  record,
  onClose,
  onSaved,
  onError,
}: {
  record: AdminManagedRecord<InsurancePolicy>;
  onClose: () => void;
  onSaved: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}) {
  const p = record.data;
  const [planName, setPlanName] = useState(p.planName);
  const [coverageCategory, setCoverageCategory] = useState<CoverageCategory>(
    p.coverageCategory
  );
  const [sumInsured, setSumInsured] = useState(String(p.sumInsured));
  const [annualPremium, setAnnualPremium] = useState(String(p.annualPremium));
  const [nomineeName, setNomineeName] = useState(p.nomineeName);
  const [status, setStatus] = useState<PolicyStatus>(p.status);
  const [renewalDate, setRenewalDate] = useState(p.renewalDate);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminSavePolicy(p.id, record.source, {
        planName,
        coverageCategory,
        sumInsured: Number(sumInsured) || p.sumInsured,
        annualPremium: Number(annualPremium) || p.annualPremium,
        nomineeName,
        status,
        renewalDate,
      });
      await onSaved(`Policy ${p.policyNumber} updated.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save policy.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[105] bg-[#062a4e]/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-[22px] max-w-[480px] w-full overflow-hidden shadow-2xl border border-[#c5d8e6]">
        <div className="bg-[#062a4e] text-white px-6 py-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#8ce0df]">
              Edit Insurance Policy
            </p>
            <h3 className="text-base font-extrabold">{p.policyNumber}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-3.5">
          <div>
            <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
              Plan Name
            </label>
            <input
              type="text"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                Category
              </label>
              <select
                value={coverageCategory}
                onChange={(e) =>
                  setCoverageCategory(e.target.value as CoverageCategory)
                }
                className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-bold bg-white"
              >
                <option value="Term Life">Term Life</option>
                <option value="Health Guard">Health Guard</option>
                <option value="Loan Shield">Loan Shield</option>
                <option value="Business Asset">Business Asset</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PolicyStatus)}
                className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-bold bg-white"
              >
                <option value="Active">Active</option>
                <option value="Pending">Pending</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                Sum Insured (INR)
              </label>
              <input
                type="number"
                value={sumInsured}
                onChange={(e) => setSumInsured(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-bold font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                Annual Premium (INR)
              </label>
              <input
                type="number"
                value={annualPremium}
                onChange={(e) => setAnnualPremium(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-bold font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                Nominee Name
              </label>
              <input
                type="text"
                value={nomineeName}
                onChange={(e) => setNomineeName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#062a4e] mb-1">
                Renewal Date
              </label>
              <input
                type="text"
                value={renewalDate}
                onChange={(e) => setRenewalDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] text-xs font-semibold"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-[#cbd5e1] text-xs font-bold text-[#4b647d] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Policy Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
