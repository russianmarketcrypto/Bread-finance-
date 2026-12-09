import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { AdminPanel } from './components/AdminPanel';
import { ApplicationWizard } from './components/ApplicationWizard';
import { AuthView } from './components/AuthView';
import { ConsentAndAppPrompts } from './components/ConsentAndAppPrompts';
import { CustomerDashboard } from './components/CustomerDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { LandingPage } from './components/LandingPage';
import { Navbar } from './components/Navbar';
import { ProductPages } from './components/ProductPages';
import { auth } from './lib/firebase';
import {
  clearLocalSession,
  getLocalSessionUser,
} from './services/localPortalService';
import { loadPortalRecords } from './services/portalService';
import type {
  ApplicantDossier,
  ApplicationPreset,
  AppRoute,
  ClientWallet,
  CustomerProfile,
  InsurancePolicy,
  LoanApplication,
  PortalUser,
  Repayment,
  WalletTransaction,
} from './types/finance';

const DEFAULT_PRESET: ApplicationPreset = {
  mode: 'loan',
  loanType: 'Personal Loan',
  principalAmount: 500000,
  interestRateAnnual: 11.49,
  tenureMonths: 36,
};

const DEFAULT_WALLET: ClientWallet = {
  userId: '',
  balance: 0,
  totalCredited: 0,
  totalWithdrawn: 0,
  withdrawalOtp: '',
  otpRequired: true,
  bankName: '',
  bankAccountMasked: '',
  bankIfsc: '',
  status: 'Active',
};

const ADMIN_HASH = '#admin12';
const ADMIN_USER = 'ramram12';
const ADMIN_PASS = 'Ram@112233';

function isRunningAsInstalledApp(): boolean {
  if (typeof window === 'undefined') return false;
  const standaloneDisplay = ['standalone', 'minimal-ui', 'fullscreen'].some(
    (mode) => window.matchMedia(`(display-mode: ${mode})`).matches
  );
  const iosStandalone = Boolean(
    (window.navigator as { standalone?: boolean }).standalone
  );
  return standaloneDisplay || iosStandalone;
}

function BreadFinanceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [localUser, setLocalUser] = useState<PortalUser | null>(() =>
    getLocalSessionUser()
  );
  const [route, setRoute] = useState<AppRoute>('home');
  const [preset, setPreset] = useState<ApplicationPreset>(DEFAULT_PRESET);

  const [isAdminHashActive, setIsAdminHashActive] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.location.hash === ADMIN_HASH : false
  );
  const [isAdminUnlocked, setIsAdminUnlocked] = useState<boolean>(false);
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminLoginError, setAdminLoginError] = useState('');

  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [dossier, setDossier] = useState<ApplicantDossier | null>(null);
  const [loans, setLoans] = useState<LoanApplication[]>([]);
  const [policies, setPolicies] = useState<InsurancePolicy[]>([]);
  const [repayments, setRepayments] = useState<Repayment[]>([]);
  const [wallet, setWallet] = useState<ClientWallet>(DEFAULT_WALLET);
  const [walletTransactions, setWalletTransactions] = useState<
    WalletTransaction[]
  >([]);
  const [loadingData, setLoadingData] = useState(false);

  const [openCookie, setOpenCookie] = useState(false);
  const [openInstall, setOpenInstall] = useState(false);
  const [openPrivacy, setOpenPrivacy] = useState(false);
  const [isAppInstalled, setIsAppInstalled] = useState<boolean>(() =>
    isRunningAsInstalledApp()
  );

  useEffect(() => {
    const syncInstallState = () => {
      setIsAppInstalled(isRunningAsInstalledApp());
    };

    const handleBeforeInstallPrompt = () => {
      // Browser-ൽ install prompt ലഭ്യമാണെങ്കിൽ ആപ്പ് നിലവിൽ install ചെയ്തിട്ടില്ല എന്ന് അർത്ഥം
      setIsAppInstalled(isRunningAsInstalledApp());
    };

    const handleAppInstalled = () => {
      setIsAppInstalled(true);
      setOpenInstall(false);
    };

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    syncInstallState();

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('focus', syncInstallState);
    document.addEventListener('visibilitychange', syncInstallState);
    mediaQuery.addEventListener('change', syncInstallState);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('focus', syncInstallState);
      document.removeEventListener('visibilitychange', syncInstallState);
      mediaQuery.removeEventListener('change', syncInstallState);
    };
  }, []);

  const handleOpenInstallApp = useCallback(() => {
    const installedNow = isRunningAsInstalledApp();
    setIsAppInstalled(installedNow);
    if (!installedNow) {
      setOpenInstall(true);
    }
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      const active = window.location.hash === ADMIN_HASH;
      setIsAdminHashActive(active);
      if (!active) {
        setIsAdminUnlocked(false);
        setAdminLoginError('');
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const activeUser: PortalUser | null = firebaseUser
    ? {
        uid: firebaseUser.uid,
        displayName: firebaseUser.displayName,
        email: firebaseUser.email,
        isLocalSession: false,
      }
    : localUser;

  const loadCustomerRecords = useCallback(async (uid: string) => {
    setLoadingData(true);
    try {
      const data = await loadPortalRecords(uid);
      setProfile(data.profile);
      setDossier(data.dossier);
      setLoans(data.loans);
      setPolicies(data.policies);
      setRepayments(data.repayments);
      setWallet(data.wallet);
      setWalletTransactions(data.walletTransactions);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setFirebaseUser(nextUser);
      setAuthReady(true);
      if (!nextUser && !getLocalSessionUser()) {
        setProfile(null);
        setDossier(null);
        setLoans([]);
        setPolicies([]);
        setRepayments([]);
        setWallet(DEFAULT_WALLET);
        setWalletTransactions([]);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (authReady && activeUser) {
      loadCustomerRecords(activeUser.uid);
    }
  }, [authReady, activeUser?.uid, loadCustomerRecords]);

  const navigate = (nextRoute: AppRoute) => {
    const safeRoute: AppRoute = nextRoute === 'admin' ? 'home' : nextRoute;

    if (window.location.hash === ADMIN_HASH) {
      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );
      setIsAdminHashActive(false);
      setIsAdminUnlocked(false);
    }

    if (safeRoute === 'dashboard' && !activeUser) {
      setRoute('signin');
    } else {
      setRoute(safeRoute);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartApplication = (nextPreset: ApplicationPreset) => {
    setPreset(nextPreset);
    setRoute('apply');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignOut = async () => {
    if (firebaseUser) {
      await signOut(auth);
    }
    clearLocalSession();
    setLocalUser(null);
    setProfile(null);
    setDossier(null);
    setLoans([]);
    setPolicies([]);
    setRepayments([]);
    setWallet(DEFAULT_WALLET);
    setWalletTransactions([]);
    setRoute('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAdminLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (adminUsername.trim() === ADMIN_USER && adminPassword === ADMIN_PASS) {
      setIsAdminUnlocked(true);
      setAdminLoginError('');
      setAdminPassword('');
    } else {
      setAdminLoginError('Username അല്ലെങ്കിൽ Password തെറ്റാണ്.');
    }
  };

  const handleExitAdmin = () => {
    setIsAdminUnlocked(false);
    setAdminUsername('');
    setAdminPassword('');
    setAdminLoginError('');
    if (window.location.hash === ADMIN_HASH) {
      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );
    }
    setIsAdminHashActive(false);
    setRoute(activeUser ? 'dashboard' : 'home');
  };

  if (isAdminHashActive) {
    if (isAdminUnlocked) {
      return (
        <div className="min-h-screen flex flex-col bg-white text-[#162b40]">
          <main className="flex-1">
            <AdminPanel
              firebaseUser={firebaseUser}
              onRefreshActiveClient={async () => {
                if (activeUser) {
                  await loadCustomerRecords(activeUser.uid);
                }
              }}
              onExitAdmin={handleExitAdmin}
            />
          </main>
        </div>
      );
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f4f7fb] p-4 text-[#162b40]">
        <form
          onSubmit={handleAdminLoginSubmit}
          className="w-full max-w-sm bg-white border border-[#dce7f0] rounded-2xl p-6 shadow-md space-y-4"
        >
          <h2 className="text-lg font-extrabold text-[#05223e]">
            Admin Login
          </h2>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-[#385066]">
              Username
            </label>
            <input
              type="text"
              value={adminUsername}
              onChange={(e) => setAdminUsername(e.target.value)}
              autoComplete="username"
              required
              className="w-full px-3 py-2 text-sm border border-[#cbd5e1] rounded-lg focus:outline-none focus:border-[#0f7f8b]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-[#385066]">
              Password
            </label>
            <input
              type="password"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              autoComplete="current-password"
              required
              className="w-full px-3 py-2 text-sm border border-[#cbd5e1] rounded-lg focus:outline-none focus:border-[#0f7f8b]"
            />
          </div>

          {adminLoginError && (
            <p className="text-xs font-semibold text-red-600">
              {adminLoginError}
            </p>
          )}

          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-xl bg-[#062a4e] hover:bg-[#0f7f8b] text-white text-xs font-extrabold transition-colors cursor-pointer"
          >
            Login
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#162b40]">
      <Navbar
        currentRoute={route}
        isAuthenticated={Boolean(activeUser)}
        onNavigate={navigate}
      />

      <main className="flex-1">
        {route === 'home' && (
          <LandingPage
            isAuthenticated={Boolean(firebaseUser)}
            defaultName={profile?.fullName || activeUser?.displayName || ''}
            defaultPhone={profile?.phone || ''}
            isAppInstalled={isAppInstalled}
            onNavigate={navigate}
            onStartApplication={handleStartApplication}
            onOpenInstallApp={handleOpenInstallApp}
          />
        )}

        {(route === 'personal-loans' ||
          route === 'business-loans' ||
          route === 'insurance' ||
          route === 'calculator') && (
          <ProductPages
            product={route}
            onStartApplication={handleStartApplication}
          />
        )}

        {route === 'signin' && (
          <AuthView
            onSuccess={(nextLocal) => {
              if (nextLocal) {
                setLocalUser(nextLocal);
                loadCustomerRecords(nextLocal.uid);
              }
              setRoute('dashboard');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onStartNewApplication={() => handleStartApplication(DEFAULT_PRESET)}
            onOpenAdmin={() => navigate('home')}
          />
        )}

        {route === 'apply' && (
          <ApplicationWizard
            user={activeUser}
            profile={profile}
            preset={preset}
            onCompleted={async (nextLocal) => {
              if (nextLocal) {
                setLocalUser(nextLocal);
                await loadCustomerRecords(nextLocal.uid);
              } else if (auth.currentUser) {
                await loadCustomerRecords(auth.currentUser.uid);
              }
              setRoute('dashboard');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onCancel={() => navigate(activeUser ? 'dashboard' : 'home')}
          />
        )}

        {route === 'dashboard' && activeUser && (
          <CustomerDashboard
            user={activeUser}
            profile={profile}
            dossier={dossier}
            loans={loans}
            policies={policies}
            repayments={repayments}
            wallet={wallet}
            walletTransactions={walletTransactions}
            loadingData={loadingData}
            onRefresh={async () => {
              await loadCustomerRecords(activeUser.uid);
            }}
            onStartApplication={handleStartApplication}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      <Footer
        onNavigate={navigate}
        isAppInstalled={isAppInstalled}
        onOpenCookieSettings={() => setOpenCookie(true)}
        onOpenInstallApp={handleOpenInstallApp}
        onOpenPrivacy={() => setOpenPrivacy(true)}
      />

      <ConsentAndAppPrompts
        externalOpenCookie={openCookie}
        externalOpenInstall={openInstall}
        externalOpenPrivacy={openPrivacy}
        isAppInstalled={isAppInstalled}
        onAppInstalled={() => setIsAppInstalled(true)}
        onCloseCookie={() => setOpenCookie(false)}
        onCloseInstall={() => setOpenInstall(false)}
        onClosePrivacy={() => setOpenPrivacy(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BreadFinanceApp />
    </ErrorBoundary>
  );
}
