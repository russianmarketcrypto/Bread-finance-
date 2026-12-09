import { useCallback, useEffect, useState } from 'react';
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

function checkIsInstalledApp(): boolean {
  if (typeof window === 'undefined') return false;
  const displayModes = ['standalone', 'minimal-ui', 'fullscreen'];
  const matchesDisplayMode = displayModes.some((mode) =>
    window.matchMedia(`(display-mode: ${mode})`).matches
  );
  const iosStandalone = Boolean((window.navigator as { standalone?: boolean }).standalone);
  const savedFlag = localStorage.getItem('bread_finance_installed') === 'true';
  return matchesDisplayMode || iosStandalone || savedFlag;
}

function BreadFinanceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [localUser, setLocalUser] = useState<PortalUser | null>(() =>
    getLocalSessionUser()
  );
  const [route, setRoute] = useState<AppRoute>('home');
  const [preset, setPreset] = useState<ApplicationPreset>(DEFAULT_PRESET);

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
    checkIsInstalledApp()
  );

  useEffect(() => {
    const syncInstalledStatus = () => {
      setIsAppInstalled(checkIsInstalledApp());
    };

    const handleAppInstalled = () => {
      localStorage.setItem('bread_finance_installed', 'true');
      setIsAppInstalled(true);
      setOpenInstall(false);
    };

    syncInstalledStatus();
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('focus', syncInstalledStatus);

    return () => {
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('focus', syncInstalledStatus);
    };
  }, []);

  const handleOpenInstallApp = useCallback(() => {
    if (checkIsInstalledApp()) {
      setIsAppInstalled(true);
      return;
    }
    setOpenInstall(true);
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
    if (nextRoute === 'dashboard' && !activeUser) {
      setRoute('signin');
    } else {
      setRoute(nextRoute);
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
            onOpenAdmin={() => navigate('admin')}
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
            onOpenInstallApp={handleOpenInstallApp}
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

        {route === 'admin' && (
          <AdminPanel
            firebaseUser={firebaseUser}
            onRefreshActiveClient={async () => {
              if (activeUser) {
                await loadCustomerRecords(activeUser.uid);
              }
            }}
            onExitAdmin={() => navigate(activeUser ? 'dashboard' : 'home')}
          />
        )}
      </main>

      <Footer
        onNavigate={navigate}
        onOpenCookieSettings={() => setOpenCookie(true)}
        onOpenInstallApp={handleOpenInstallApp}
        onOpenPrivacy={() => setOpenPrivacy(true)}
      />

      {!isAppInstalled && (
        <ConsentAndAppPrompts
          externalOpenCookie={openCookie}
          externalOpenInstall={openInstall}
          externalOpenPrivacy={openPrivacy}
          onCloseCookie={() => setOpenCookie(false)}
          onCloseInstall={() => setOpenInstall(false)}
          onClosePrivacy={() => setOpenPrivacy(false)}
        />
      )}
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
