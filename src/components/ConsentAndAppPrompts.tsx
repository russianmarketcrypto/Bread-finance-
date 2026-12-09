import { useEffect, useState } from 'react';
import {
  Check,
  Cookie,
  Download,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { saveConsentAndApply } from '../lib/analyticsLoader';

declare global {
  interface Window {
    __deferredPWAInstallPrompt?: {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
    } | null;
  }
}

interface ConsentAndAppPromptsProps {
  externalOpenCookie: boolean;
  externalOpenInstall: boolean;
  externalOpenPrivacy: boolean;
  onCloseCookie: () => void;
  onCloseInstall: () => void;
  onClosePrivacy: () => void;
}

function checkIsAppInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  const isStandalone = ['standalone', 'minimal-ui', 'fullscreen'].some(
    (mode) => window.matchMedia(`(display-mode: ${mode})`).matches
  );
  const isIosStandalone = Boolean(
    (window.navigator as { standalone?: boolean }).standalone
  );
  const isSavedInstalled =
    localStorage.getItem('bread_finance_app_installed') === 'true';
  return isStandalone || isIosStandalone || isSavedInstalled;
}

export function ConsentAndAppPrompts({
  externalOpenCookie,
  externalOpenInstall,
  externalOpenPrivacy,
  onCloseCookie,
  onCloseInstall,
  onClosePrivacy,
}: ConsentAndAppPromptsProps) {
  // Always visible on load with no close/skip buttons; hides after user chooses an option to continue
  const [showCookieCard, setShowCookieCard] = useState(true);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(true);
  const [personalizationEnabled, setPersonalizationEnabled] = useState(true);
  const [cookieSavedNotice, setCookieSavedNotice] = useState<string | null>(
    null
  );

  const [isInstalled, setIsInstalled] = useState<boolean>(() =>
    checkIsAppInstalled()
  );
  const [installInstructions, setInstallInstructions] = useState(false);
  const [installConfirmed, setInstallConfirmed] = useState(false);

  const [privacyOpen, setPrivacyOpen] = useState(false);

  useEffect(() => {
    const syncInstalled = () => {
      setIsInstalled(checkIsAppInstalled());
    };

    const handleAppInstalled = () => {
      localStorage.setItem('bread_finance_app_installed', 'true');
      setIsInstalled(true);
      setInstallConfirmed(true);
    };

    syncInstalled();
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('focus', syncInstalled);

    return () => {
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('focus', syncInstalled);
    };
  }, []);

  useEffect(() => {
    if (externalOpenCookie) {
      setShowCookieCard(true);
      setCookieSavedNotice(null);
      onCloseCookie();
    }
  }, [externalOpenCookie, onCloseCookie]);

  useEffect(() => {
    if (externalOpenInstall) {
      if (checkIsAppInstalled()) {
        setIsInstalled(true);
      } else {
        setInstallInstructions(false);
        setInstallConfirmed(false);
      }
      onCloseInstall();
    }
  }, [externalOpenInstall, onCloseInstall]);

  useEffect(() => {
    if (externalOpenPrivacy) {
      setPrivacyOpen(true);
    }
  }, [externalOpenPrivacy]);

  const saveCookieConsent = (analytics: boolean, personalization: boolean) => {
    saveConsentAndApply(analytics, personalization);
    setCookieSavedNotice(
      analytics
        ? 'All cookies accepted. Continuing...'
        : 'Essential cookies saved. Continuing...'
    );
    setCustomizeOpen(false);
    window.setTimeout(() => {
      setShowCookieCard(false);
      setCookieSavedNotice(null);
    }, 450);
  };

  const handleInstallClick = async () => {
    if (checkIsAppInstalled()) {
      setIsInstalled(true);
      return;
    }

    const deferred = window.__deferredPWAInstallPrompt;
    if (deferred) {
      try {
        await deferred.prompt();
        const choice = await deferred.userChoice;
        window.__deferredPWAInstallPrompt = null;
        if (choice.outcome === 'accepted') {
          localStorage.setItem('bread_finance_app_installed', 'true');
          setIsInstalled(true);
          setInstallConfirmed(true);
          return;
        }
      } catch {
        // Fallback to manual instructions below
      }
    }
    setInstallInstructions(true);
  };

  return (
    <>
      <div className="fixed inset-x-3 bottom-3 sm:inset-x-6 sm:bottom-6 z-50 pointer-events-none flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
        {/* Cookie Choices Sheet */}
        {showCookieCard ? (
          <div
            role="dialog"
            aria-modal="false"
            aria-label="Cookie choices"
            className="pointer-events-auto w-full lg:w-[440px] bg-white border border-[#dce7f0] rounded-[20px] p-5 sm:p-6 shadow-[0_22px_50px_rgba(6,42,78,0.22)] animate-page-fade"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#e6f4f6] text-[#0f7f8b] flex items-center justify-center shrink-0">
                <Cookie className="w-5 h-5" />
              </div>

              <div className="space-y-2.5 flex-1">
                <h3 className="text-base font-extrabold text-[#05223e]">
                  Your cookie choices
                </h3>

                <p className="text-xs sm:text-sm text-[#385066] leading-relaxed">
                  We use essential cookies to keep your Bread Finance session
                  secure. With your permission, we also use functional analytics
                  to improve EMI planning and protect your account. See our{' '}
                  <button
                    type="button"
                    onClick={() => setPrivacyOpen(true)}
                    className="font-semibold text-[#0f7f8b] underline hover:text-[#062a4e] cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                  .
                </p>

                {cookieSavedNotice && (
                  <p className="text-xs font-bold text-[#15803d] flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5" />
                    {cookieSavedNotice}
                  </p>
                )}

                {customizeOpen && (
                  <div className="p-3 rounded-xl bg-[#f4f7fb] border border-[#dce7f0] space-y-2 text-xs">
                    <label className="flex items-center justify-between gap-2 text-[#05223e] font-semibold">
                      <span>Essential Security &amp; Auth</span>
                      <span className="text-[#0f7f8b]">Always Active</span>
                    </label>
                    <label className="flex items-center justify-between gap-2 text-[#385066] cursor-pointer">
                      <span>Functional Analytics</span>
                      <input
                        type="checkbox"
                        checked={analyticsEnabled}
                        onChange={(e) => setAnalyticsEnabled(e.target.checked)}
                        className="accent-[#0f7f8b] w-4 h-4"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-[#385066] cursor-pointer">
                      <span>Loan Offer Personalization</span>
                      <input
                        type="checkbox"
                        checked={personalizationEnabled}
                        onChange={(e) =>
                          setPersonalizationEnabled(e.target.checked)
                        }
                        className="accent-[#0f7f8b] w-4 h-4"
                      />
                    </label>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => saveCookieConsent(true, true)}
                    className="px-4 py-2 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Accept all
                  </button>
                  <button
                    type="button"
                    onClick={() => saveCookieConsent(false, false)}
                    className="px-4 py-2 rounded-full border border-[#cbd5e1] bg-white hover:bg-[#f4f7fb] text-[#05223e] text-xs font-bold transition-colors cursor-pointer"
                  >
                    Reject optional
                  </button>
                  {customizeOpen ? (
                    <button
                      type="button"
                      onClick={() =>
                        saveCookieConsent(
                          analyticsEnabled,
                          personalizationEnabled
                        )
                      }
                      className="px-3 py-2 text-xs font-bold text-[#0f7f8b] hover:underline cursor-pointer"
                    >
                      Save preferences
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCustomizeOpen(true)}
                      className="px-2 py-2 text-xs font-semibold text-[#05223e] underline hover:text-[#0f7f8b] cursor-pointer"
                    >
                      Customize
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="hidden lg:block" />
        )}

        {/* Install Mobile / Web App Card */}
        {!isInstalled && (
          <div
            role="dialog"
            aria-modal="false"
            aria-label="Get the Bread Finance app"
            className="pointer-events-auto w-full lg:w-[410px] bg-[#062a4e] text-white border border-white/15 rounded-[20px] p-5 sm:p-6 shadow-[0_24px_55px_rgba(6,42,78,0.45)] animate-page-fade"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#0f7f8b] text-white flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-white">
                  Get the Bread Finance app
                </h3>
                <p className="text-xs text-white/80 leading-relaxed">
                  Install the Bread Finance app on your phone for faster access to
                  your EMI tracker, loan receipts, and policies.
                </p>
              </div>
            </div>

            {installConfirmed ? (
              <div className="mt-4 p-3 rounded-xl bg-white/10 text-xs font-semibold text-[#8ce0df] flex items-center gap-2">
                <Check className="w-4 h-4" />
                Bread Finance app installation started on your device.
              </div>
            ) : (
              <>
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={handleInstallClick}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Download App
                  </button>
                </div>

                {installInstructions ? (
                  <p className="mt-3 text-[11px] text-white/80 leading-relaxed">
                    In Chrome on Android, tap the browser menu (⋮) and choose{' '}
                    <strong className="text-white">Install app</strong> or{' '}
                    <strong className="text-white">Add to Home screen</strong>.
                    On iPhone Safari, tap{' '}
                    <strong className="text-white">Share</strong> then{' '}
                    <strong className="text-white">Add to Home Screen</strong>.
                  </p>
                ) : (
                  <p className="mt-3 text-[11px] text-white/60 leading-relaxed">
                    Install directly to your Android or iOS home screen, or keep
                    using the website instead.
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Privacy Policy Modal */}
      {privacyOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bread Finance Privacy Policy"
          className="fixed inset-0 z-50 bg-[#05223e]/70 backdrop-blur-xs flex items-center justify-center p-5"
        >
          <div className="bg-white rounded-[22px] border border-[#dce7f0] max-w-lg w-full p-7 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b]">
                  Data Governance
                </p>
                <h3 className="text-xl font-extrabold text-[#05223e]">
                  Bread Finance Privacy Policy
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPrivacyOpen(false);
                  onClosePrivacy();
                }}
                aria-label="Close privacy policy"
                className="p-1.5 rounded-lg hover:bg-[#f4f7fb] text-[#4b647d] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-[#385066] leading-relaxed">
              <p>
                Bread Finance Credit Co. Ltd. encrypts all KYC identifiers,
                loan applications, and repayment records under RBI Digital
                Lending guidelines. Your personal profile is isolated strictly
                to your authenticated session.
              </p>
              <p>
                Essential cookies are used solely for authentication session
                integrity. Optional analytics help refine EMI calculator
                defaults and never sell borrower data to third-party brokers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPrivacyOpen(false);
                onClosePrivacy();
              }}
              className="w-full py-2.5 rounded-full bg-[#062a4e] text-white text-xs font-bold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
