import { useState, type FormEvent } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, Lock, ShieldCheck } from 'lucide-react';
import { FIELD_LIMITS } from '../lib/financeMath';
import { auth, googleProvider } from '../lib/firebase';
import { createOrUpdateLocalSessionUser } from '../services/localPortalService';
import type { PortalUser } from '../types/finance';

interface AuthViewProps {
  onSuccess: (localSession?: PortalUser) => void;
  onStartNewApplication: () => void;
  onOpenAdmin: () => void;
}

export function AuthView({
  onSuccess,
  onStartNewApplication,
  onOpenAdmin,
}: AuthViewProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Fallback direct-details sign-in when Google Sign-In isn't used
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [detailsError, setDetailsError] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onSuccess();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Google Sign-In could not be completed.';
      if (msg.includes('popup-closed-by-user')) {
        setError(
          'Google Sign-In popup was closed. You can retry or enter your details below to continue.'
        );
      } else if (msg.includes('popup-blocked')) {
        setError(
          'Popup was blocked by your browser. Allow popups or enter your details below to continue.'
        );
      } else {
        setError(
          'Google Sign-In is unavailable right now. Enter your details below to continue immediately.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDetailsContinue = (e: FormEvent) => {
    e.preventDefault();
    setDetailsError('');

    if (fullName.trim().length < FIELD_LIMITS.FULL_NAME_MIN) {
      setDetailsError('Please enter your full name.');
      return;
    }
    if (!/^[+\d\s-]{7,20}$/.test(phone.trim())) {
      setDetailsError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setDetailsError('Please enter a valid email address.');
      return;
    }

    const sessionUser = createOrUpdateLocalSessionUser({
      fullName,
      phone,
      email,
    });
    onSuccess(sessionUser);
  };

  return (
    <section className="py-12 sm:py-16 bg-[#f4f7fb] min-h-[78vh] flex items-center animate-page-fade">
      <div className="max-w-[1040px] w-full mx-auto px-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-[24px] overflow-hidden border border-[#c5d8e6] bg-white shadow-[0_24px_55px_rgba(6,42,78,0.1)]">
          {/* Left Architectural Panel */}
          <div className="lg:col-span-6 bg-[#062a4e] text-white flex flex-col justify-between overflow-hidden">
            <div className="relative h-56 sm:h-64 w-full bg-[#051d36]">
              <img
                src="/src/assets/images/login_portal_banner_1796755949814.jpg"
                alt="Bread Finance corporate headquarters facade at twilight"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#062a4e] to-transparent pointer-events-none" />
            </div>

            <div className="p-7 sm:p-9 space-y-5 flex-1 flex flex-col justify-between">
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#8ce0df]">
                  Bread Finance Customer Portal
                </p>
                <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight">
                  Manage loans, EMIs &amp; active protection in one place
                </h1>
                <p className="text-sm text-white/80 leading-relaxed">
                  Review your repayment schedule, download instant GST &amp;
                  EMI receipts, update insurance nominees, or submit a new
                  credit request.
                </p>
              </div>

              <div className="pt-4 border-t border-white/15 flex flex-wrap items-center gap-4 text-xs text-white/75">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#8ce0df]" />
                  RBI Registered NBFC
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-[#8ce0df]" />
                  Verified Session Security
                </span>
              </div>
            </div>
          </div>

          {/* Right Sign-In Panel */}
          <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center space-y-5 bg-white">
            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b]">
                Secure Portal Access
              </p>
              <h2 className="text-2xl font-extrabold text-[#05223e]">
                Sign in to your account
              </h2>
              <p className="text-sm text-[#4b647d]">
                Sign in with Google, or continue by entering your personal
                details below.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-[#92400e]"
              >
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full py-3.5 px-5 rounded-full bg-[#062a4e] hover:bg-[#05223e] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-3 transition-colors shadow-[0_6px_16px_rgba(6,42,78,0.2)] cursor-pointer"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="shrink-0"
              >
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12Z"
                />
                <path
                  fill="#34A853"
                  d="M3.5 7.4l3.2 2.3C7.6 7.9 9.6 6.5 12 6.5c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 8.3 2.4 5.1 4.5 3.5 7.4Z"
                />
                <path
                  fill="#FBBC05"
                  d="M12 21.6c2.6 0 4.9-.9 6.5-2.4l-3-2.5c-.8.6-1.9 1-3.5 1-2.6 0-4.9-1.8-5.7-4.2l-3.2 2.5c1.6 3.3 5 5.6 8.9 5.6Z"
                />
                <path
                  fill="#4285F4"
                  d="M21.2 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.4-1.1 2.5-2.2 3.2l3 2.5c1.8-1.7 2.9-4.2 2.9-8Z"
                />
              </svg>
              {loading ? 'Signing in...' : 'Continue with Google'}
            </button>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#dce7f0]" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-3 font-semibold text-[#4b647d]">
                  Or continue with your details
                </span>
              </div>
            </div>

            <form onSubmit={handleDetailsContinue} className="space-y-3.5">
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-bold text-[#062a4e] mb-1"
                >
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Arjun Menon"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#cbd5e1] text-sm text-[#05223e] focus:outline-none focus:border-[#0f7f8b]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="auth-phone"
                    className="block text-xs font-bold text-[#062a4e] mb-1"
                  >
                    Mobile Number
                  </label>
                  <input
                    id="auth-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98200 11223"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#cbd5e1] text-sm text-[#05223e] font-mono-num focus:outline-none focus:border-[#0f7f8b]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-bold text-[#062a4e] mb-1"
                  >
                    Email Address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#cbd5e1] text-sm text-[#05223e] focus:outline-none focus:border-[#0f7f8b]"
                  />
                </div>
              </div>

              {detailsError && (
                <p className="text-xs font-semibold text-[#dc2626]">
                  {detailsError}
                </p>
              )}

              <button
                type="submit"
                className="w-full py-3 px-5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                Continue to Customer Portal
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>

            <div className="pt-3 border-t border-[#dce7f0] space-y-2.5">
              <p className="text-xs font-semibold text-[#4b647d]">
                First time applying with Bread Finance?
              </p>
              <button
                type="button"
                onClick={onStartNewApplication}
                className="w-full py-2.5 px-5 rounded-full border border-[#0f7f8b] text-[#0f7f8b] hover:bg-[#e6f4f6] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                Start Paperless Loan or Insurance Application
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onOpenAdmin}
                className="w-full pt-1 text-center text-xs font-bold text-[#062a4e] hover:text-[#0f7f8b] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#0f7f8b]" />
                Staff &amp; Admin Command Center
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
