import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { EmiCalculator } from './EmiCalculator';
import { generateCode, FIELD_LIMITS } from '../lib/financeMath';
import { submitPortalInquiry } from '../services/portalService';
import type {
  ApplicationPreset,
  AppRoute,
  ProductInterest,
} from '../types/finance';

interface LandingPageProps {
  isAuthenticated: boolean;
  defaultName?: string;
  defaultPhone?: string;
  onNavigate: (route: AppRoute) => void;
  onStartApplication: (preset: ApplicationPreset) => void;
  onOpenInstallApp: () => void;
}

const FAQS = [
  {
    q: 'How fast is the digital approval and bank disbursement?',
    a: 'Salaried and GST-registered business applicants with verified Aadhaar and PAN e-KYC receive a final sanction letter within 3 minutes and direct NEFT/IMPS disbursement to their bank account in under 15 minutes.',
  },
  {
    q: 'Does checking my eligibility affect my credit score?',
    a: 'Checking your indicative offer and EMI plan uses a soft bureau inquiry and has zero impact on your CIBIL or Experian score. A hard bureau pull occurs only when you confirm your final loan agreement.',
  },
  {
    q: 'What are the processing fees and prepayment terms?',
    a: 'Personal and business loans carry a transparent one-time processing fee between 1.0% and 2.0% deducted from disbursement. Zero foreclosure penalties apply after 6 paid EMI installments on Flexi plans.',
  },
  {
    q: 'How do Bread Finance insurance plans integrate with loans?',
    a: 'You can purchase standalone Term Life or Health Guard coverage, or attach Loan Shield protection that settles your outstanding balance in case of unforeseen medical or income emergencies.',
  },
];

export function LandingPage({
  isAuthenticated,
  defaultName = '',
  defaultPhone = '',
  onNavigate,
  onStartApplication,
  onOpenInstallApp,
}: LandingPageProps) {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // Callback inquiry form state
  const [fullName, setFullName] = useState(defaultName);
  const [phone, setPhone] = useState(defaultPhone);
  const [productInterest, setProductInterest] =
    useState<ProductInterest>('Personal Loan');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const handleInquirySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = fullName.trim();
    const cleanPhone = phone.trim();
    const cleanMsg =
      message.trim() || `Requesting advisory callback for ${productInterest}.`;

    if (cleanName.length < FIELD_LIMITS.FULL_NAME_MIN) {
      setFormError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!/^[+\d\s-]{7,20}$/.test(cleanPhone)) {
      setFormError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (cleanMsg.length < FIELD_LIMITS.MESSAGE_MIN) {
      setFormError('Please share a brief note about your requirement.');
      return;
    }

    setSubmitting(true);
    try {
      await submitPortalInquiry({
        fullName: cleanName,
        phone: cleanPhone,
        productInterest,
        message: cleanMsg,
      });
      setSubmittedRef(generateCode('BF-CB'));
      setMessage('');
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Could not submit inquiry right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="animate-page-fade">
      {/* 1. Atmospheric Navy Hero Section */}
      <section className="relative bg-[#062a4e] text-white overflow-hidden">
        {!heroImgFailed && (
          <img
            src="/src/assets/images/login_portal_banner_1796755949814.jpg"
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-25"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#062a4e]/85 via-[#062a4e]/88 to-[#05223e]"
        />

        <div className="relative z-10 max-w-[1200px] mx-auto px-5 pt-12 pb-14 sm:pt-16 sm:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            {/* Left Dominant Statement */}
            <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
              <p className="text-xs sm:text-sm font-semibold text-[#dbeafe]">
                Trusted by 50,000+ Indian borrowers &amp; MSMEs
              </p>

              <h1 className="text-[clamp(2.35rem,4.5vw,3.8rem)] font-extrabold leading-[1.08] tracking-tight text-white">
                Borrow &amp; Protect,
                <span className="block font-serif-display font-bold text-[#8ce0df] mt-1">
                  The Intelligent Way
                </span>
              </h1>

              <p className="text-base sm:text-[1.1rem] text-white/85 max-w-[54ch] leading-relaxed">
                Bread Finance Credit Co. Ltd. — the paperless digital lending and
                insurance platform for India. Personal loans, business credit,
                term life, health cover, and instant e-KYC.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    onStartApplication({
                      mode: 'loan',
                      loanType: 'Personal Loan',
                      principalAmount: 500000,
                      interestRateAnnual: 11.49,
                      tenureMonths: 36,
                    })
                  }
                  className="px-7 py-4 rounded-xl bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-sm sm:text-base font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(15,127,139,0.34)] transition-colors cursor-pointer"
                >
                  Apply for Credit Today
                  <ArrowRight className="w-4 h-4" />
                </button>

                <a
                  href="#emi-planner"
                  className="px-7 py-4 rounded-xl border border-white/25 bg-white/8 hover:bg-white/15 text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Calculator className="w-4 h-4 text-[#8ce0df]" />
                  Try Calculators
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 pt-2 text-xs sm:text-sm text-white/80">
                <span className="inline-flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#8ce0df]" />
                  No hidden charges
                </span>
                <span className="inline-flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#8ce0df]" />
                  RBI registered NBFC
                </span>
                <span className="inline-flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#8ce0df]" />
                  Same-day onboarding
                </span>
              </div>
            </div>

            {/* Right Desktop Spotlight Panel */}
            <div className="lg:col-span-5 flex flex-col justify-between bg-white/8 backdrop-blur-xs border border-white/15 rounded-[22px] p-6 sm:p-7 space-y-5">
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#8ce0df]">
                  Instant Sanction Desk
                </p>
                <h2 className="text-xl font-bold text-white">
                  Compare limits &amp; starting rates
                </h2>
              </div>

              <div className="divide-y divide-white/15">
                <button
                  type="button"
                  onClick={() => onNavigate('personal-loans')}
                  className="w-full py-4 text-left flex items-center justify-between gap-4 hover:bg-white/5 px-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-bold text-white">
                      Personal Loans
                    </p>
                    <p className="text-xs text-white/70">
                      Zero collateral · 6–60 months
                    </p>
                  </div>
                  <div className="text-right font-mono-num">
                    <p className="text-sm font-extrabold text-[#8ce0df]">
                      Up to ₹25L
                    </p>
                    <p className="text-xs text-white/70">10.49% p.a.</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('business-loans')}
                  className="w-full py-4 text-left flex items-center justify-between gap-4 hover:bg-white/5 px-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-bold text-white">
                      Business Working Capital
                    </p>
                    <p className="text-xs text-white/70">
                      GST &amp; bank statement underwriting
                    </p>
                  </div>
                  <div className="text-right font-mono-num">
                    <p className="text-sm font-extrabold text-[#8ce0df]">
                      Up to ₹75L
                    </p>
                    <p className="text-xs text-white/70">12.75% p.a.</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('insurance')}
                  className="w-full py-4 text-left flex items-center justify-between gap-4 hover:bg-white/5 px-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-bold text-white">
                      Term Life &amp; Health Shield
                    </p>
                    <p className="text-xs text-white/70">
                      10,000+ cashless hospitals
                    </p>
                  </div>
                  <div className="text-right font-mono-num">
                    <p className="text-sm font-extrabold text-[#8ce0df]">
                      Up to ₹1 Cr
                    </p>
                    <p className="text-xs text-white/70">Instant e-Policy</p>
                  </div>
                </button>
              </div>

              <div className="pt-3 border-t border-white/15 flex items-center justify-between gap-4 text-xs text-white/80">
                <span>100% Digital e-KYC</span>
                <button
                  type="button"
                  onClick={onOpenInstallApp}
                  className="font-bold text-[#8ce0df] hover:text-white underline cursor-pointer"
                >
                  Download Mobile App
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 1b. Light Quick-Metrics Strip (mirrors reference fold transition) */}
      <section className="bg-white border-b border-[#dce7f0] py-8">
        <div className="max-w-[1200px] mx-auto px-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-[#f4f7fb] border border-[#dce7f0]">
              <p className="text-xs font-semibold text-[#4b647d]">
                Personal Credit
              </p>
              <p className="text-2xl font-extrabold text-[#05223e] font-mono-num mt-1">
                ₹25 Lakhs
              </p>
              <p className="text-xs text-[#4b647d] mt-1">
                Flexible 12–60 month tenure
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#f4f7fb] border border-[#dce7f0]">
              <p className="text-xs font-semibold text-[#4b647d]">
                Business Working Capital
              </p>
              <p className="text-2xl font-extrabold text-[#05223e] font-mono-num mt-1">
                ₹75 Lakhs
              </p>
              <p className="text-xs text-[#4b647d] mt-1">
                Fast GST &amp; cash-flow approval
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#f4f7fb] border border-[#dce7f0]">
              <p className="text-xs font-semibold text-[#4b647d]">
                Interest Rates From
              </p>
              <p className="text-2xl font-extrabold text-[#0f7f8b] font-mono-num mt-1">
                10.49% p.a.
              </p>
              <p className="text-xs text-[#4b647d] mt-1">
                Fixed reducing-balance schedule
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#f4f7fb] border border-[#dce7f0]">
              <p className="text-xs font-semibold text-[#4b647d]">
                Digital Disbursal
              </p>
              <p className="text-2xl font-extrabold text-[#05223e] font-mono-num mt-1">
                &lt; 15 mins
              </p>
              <p className="text-xs text-[#4b647d] mt-1">
                Instant NACH mandate &amp; e-Sign
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Product Bento Showcase */}
      <section className="py-14 bg-[#f4f7fb] border-t border-b border-[#dce7f0]">
        <div className="max-w-[1200px] mx-auto px-5 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b] mb-1">
                Core Financial Suite
              </p>
              <h2 className="text-3xl font-extrabold text-[#05223e] tracking-tight">
                Structured credit &amp; protection for every milestone
              </h2>
            </div>
            <p className="text-sm text-[#4b647d] max-w-md">
              Select a product line to inspect eligibility criteria, compare
              indicative rates, or begin an instant digital application.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Personal Loans Featured */}
            <article className="lg:col-span-7 bg-white border border-[#dce7f0] rounded-[22px] overflow-hidden flex flex-col justify-between shadow-[0_2px_12px_rgba(6,42,78,0.04)]">
              <div className="h-60 overflow-hidden bg-[#062a4e]">
                <img
                  src="/src/assets/images/personal_loan_lifestyle_1796755949732.jpg"
                  alt="Couple planning home renovation financed by a personal loan"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-7 flex-1 flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#0f7f8b]">
                    01. Personal Loans · 10.49% – 16.50% p.a.
                  </p>
                  <h3 className="text-2xl font-bold text-[#05223e]">
                    Unsecured Personal Loans up to ₹25 Lakhs
                  </h3>
                  <p className="text-sm text-[#385066] leading-relaxed">
                    Designed for home upgrades, medical priorities, family
                    events, or debt consolidation with fixed monthly EMIs and
                    zero collateral requirements.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('personal-loans')}
                    className="px-5 py-2.5 rounded-full bg-[#062a4e] hover:bg-[#05223e] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    Explore Personal Loans
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onStartApplication({
                        mode: 'loan',
                        loanType: 'Personal Loan',
                        principalAmount: 400000,
                        interestRateAnnual: 10.99,
                        tenureMonths: 36,
                      })
                    }
                    className="px-5 py-2.5 rounded-full border border-[#c5d8e6] text-[#062a4e] hover:bg-[#f4f7fb] text-xs font-bold transition-colors cursor-pointer"
                  >
                    Apply Now
                  </button>
                </div>
              </div>
            </article>

            {/* Business Loans */}
            <article className="lg:col-span-5 bg-white border border-[#dce7f0] rounded-[22px] overflow-hidden flex flex-col justify-between shadow-[0_2px_12px_rgba(6,42,78,0.04)]">
              <div className="h-60 overflow-hidden bg-[#062a4e]">
                <img
                  src="/src/assets/images/business_loan_growth_1796755951572.jpg"
                  alt="Independent roastery founder reviewing operations on tablet"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-7 flex-1 flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#0f7f8b]">
                    02. MSME &amp; Business Loans · Up to ₹75 Lakhs
                  </p>
                  <h3 className="text-2xl font-bold text-[#05223e]">
                    Working Capital &amp; Equipment Credit
                  </h3>
                  <p className="text-sm text-[#385066] leading-relaxed">
                    Fast cash-flow underwriting using GST returns and digital
                    bank statements to fund inventory, payroll, or expansion.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('business-loans')}
                    className="px-5 py-2.5 rounded-full bg-[#062a4e] hover:bg-[#05223e] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    Explore Business Credit
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>

            {/* Insurance Coverage Wide */}
            <article className="lg:col-span-12 bg-white border border-[#dce7f0] rounded-[22px] overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-[0_2px_12px_rgba(6,42,78,0.04)]">
              <div className="lg:col-span-5 min-h-[240px] bg-[#062a4e]">
                <img
                  src="/src/assets/images/insurance_protection_1796755949853.jpg"
                  alt="Multi-generational family relaxing together in sunlit home"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="lg:col-span-7 p-7 sm:p-9 flex flex-col justify-center gap-4">
                <p className="text-xs font-semibold text-[#0f7f8b]">
                  03. Digital Insurance Protection · Instant e-Policy Issuance
                </p>
                <h3 className="text-2xl font-bold text-[#05223e]">
                  Term Life, Health Guard &amp; Loan Shield Protection
                </h3>
                <p className="text-sm text-[#385066] max-w-2xl leading-relaxed">
                  Safeguard your family and business assets with cashless
                  hospitalization across 10,000+ network hospitals, pure term life
                  cover up to ₹5 Crore, and automated EMI protection riders.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('insurance')}
                    className="px-5 py-2.5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    Compare Coverage Plans
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onStartApplication({
                        mode: 'insurance',
                        coverageCategory: 'Health Guard',
                        planName: 'Bread Health Guard Family Floater',
                        sumInsured: 1000000,
                      })
                    }
                    className="px-5 py-2.5 rounded-full border border-[#c5d8e6] text-[#062a4e] hover:bg-[#f4f7fb] text-xs font-bold transition-colors cursor-pointer"
                  >
                    Protect Now
                  </button>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 3. Signature Curved Navy Band */}
      <section className="bf-curved-navy-band">
        <div className="max-w-[1200px] mx-auto px-5 relative z-10">
          <div className="text-center max-w-2xl mx-auto mb-12 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#8ce0df]">
              Why Borrowers Choose Bread Finance
            </p>
            <h2 className="text-3xl font-extrabold text-white">
              Transparent terms without branch visits
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="text-center px-4">
              <div className="bf-medallion-icon">
                <FileCheck2 className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">
                100% Paperless e-KYC
              </h3>
              <p className="text-sm text-white/80 leading-relaxed">
                Verify identity securely with PAN, Aadhaar OTP, and digital
                statement retrieval in under 3 minutes.
              </p>
            </div>

            <div className="text-center px-4">
              <div className="bf-medallion-icon">
                <Zap className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">
                Instant Decisioning
              </h3>
              <p className="text-sm text-white/80 leading-relaxed">
                Receive clear APR disclosures, exact processing fees, and
                sanction terms upfront before signing.
              </p>
            </div>

            <div className="text-center px-4">
              <div className="bf-medallion-icon">
                <ShieldCheck className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">
                RBI-Regulated Security
              </h3>
              <p className="text-sm text-white/80 leading-relaxed">
                Bank-grade encryption, strict data isolation, and transparent
                grievance redressal standards.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Interactive EMI Calculator */}
      <section id="emi-planner" className="py-14 bg-white">
        <div className="max-w-[1200px] mx-auto px-5">
          <EmiCalculator onApplyWithTerms={onStartApplication} />
        </div>
      </section>

      {/* 5. Signature 3-Step Stacked Flow */}
      <section className="py-14 bg-[#f4f7fb] border-t border-b border-[#dce7f0]">
        <div className="max-w-[920px] mx-auto px-5 space-y-8">
          <div className="text-center space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b]">
              Digital Onboarding
            </p>
            <h2 className="text-3xl font-extrabold text-[#05223e]">
              From application to disbursement in 3 steps
            </h2>
          </div>

          <div className="rounded-[22px] overflow-hidden border border-[#dce7f0] shadow-[0_10px_30px_rgba(6,42,78,0.08)]">
            <div className="bg-[#062a4e] text-white p-7 sm:p-9">
              <p className="text-xs font-bold uppercase tracking-wider text-[#8ce0df] mb-1">
                Step 01
              </p>
              <h3 className="text-xl font-bold mb-1.5">
                Configure your loan or insurance plan
              </h3>
              <p className="text-sm text-white/80 max-w-2xl">
                Choose your desired principal, repayment tenure, or family
                protection cover and inspect the exact monthly installment.
              </p>
            </div>

            <div className="bg-[#0f7f8b] text-white p-7 sm:p-9">
              <p className="text-xs font-bold uppercase tracking-wider text-[#e6f4f6] mb-1">
                Step 02
              </p>
              <h3 className="text-xl font-bold mb-1.5">
                Complete digital KYC &amp; income verification
              </h3>
              <p className="text-sm text-white/90 max-w-2xl">
                Sign in with your Google account, confirm your PAN and monthly
                income profile, and review your Key Fact Statement (KFS).
              </p>
            </div>

            <div className="bg-white text-[#062a4e] p-7 sm:p-9 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b] mb-1">
                  Step 03
                </p>
                <h3 className="text-xl font-bold mb-1.5">
                  Instant disbursement &amp; portal tracking
                </h3>
                <p className="text-sm text-[#385066] max-w-xl">
                  Manage active EMIs, download repayment receipts, and update
                  policy nominees anytime from your Customer Portal.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onStartApplication({
                    mode: 'loan',
                    loanType: 'Personal Loan',
                    principalAmount: 500000,
                    interestRateAnnual: 11.49,
                    tenureMonths: 36,
                  })
                }
                className="px-6 py-3 rounded-full bg-[#062a4e] hover:bg-[#05223e] text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Start Application
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 6. FAQ Accordion Shell + Advisory Callback Form */}
      <section className="py-16 bg-white">
        <div className="max-w-[1200px] mx-auto px-5 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* FAQ Shell */}
          <div className="lg:col-span-7 rounded-[22px] overflow-hidden border border-[#dce7f0] shadow-[0_10px_30px_rgba(6,42,78,0.06)] bg-white">
            <div className="bg-[#062a4e] text-white px-7 py-6">
              <p className="text-xs font-bold uppercase tracking-wider text-[#8ce0df] mb-1">
                Common Questions
              </p>
              <h2 className="text-2xl font-bold">
                Credit &amp; Policy Disclosures
              </h2>
            </div>

            <div className="divide-y divide-[#e6edf3]">
              {FAQS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={item.q} className="bg-white">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenFaqIndex(isOpen ? null : idx)
                      }
                      aria-expanded={isOpen}
                      className="w-full px-7 py-5 text-left flex items-center justify-between gap-4 hover:bg-[#f8fbfd] transition-colors cursor-pointer"
                    >
                      <span className="text-sm sm:text-base font-bold text-[#05223e]">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#0f7f8b] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-7 pb-5 text-sm text-[#385066] leading-relaxed">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Advisory Callback Form */}
          <div className="lg:col-span-5 bg-[#f4f7fb] border border-[#dce7f0] rounded-[22px] p-7 sm:p-8">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b] mb-1">
              Relationship Desk
            </p>
            <h2 className="text-2xl font-bold text-[#05223e] mb-2">
              Request a specialist callback
            </h2>
            <p className="text-sm text-[#4b647d] mb-6">
              Need help structuring a higher business credit limit or family
              insurance rider? Leave your details for a callback within 2
              business hours.
            </p>

            {submittedRef ? (
              <div className="bg-white border border-[#dce7f0] rounded-2xl p-6 space-y-3">
                <div className="inline-flex items-center gap-2 text-[#15803d] font-bold text-sm">
                  <CheckCircle2 className="w-5 h-5" />
                  Callback Request Confirmed
                </div>
                <p className="text-sm text-[#385066]">
                  Reference ID:{' '}
                  <span className="font-mono-num font-bold text-[#05223e]">
                    {submittedRef}
                  </span>
                </p>
                <p className="text-xs text-[#4b647d]">
                  A Bread Finance credit advisor will reach out on{' '}
                  <span className="font-mono-num font-semibold">{phone}</span>.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmittedRef(null)}
                  className="text-xs font-bold text-[#0f7f8b] hover:underline cursor-pointer pt-1"
                >
                  Submit another request
                </button>
              </div>
            ) : (
              <form onSubmit={handleInquirySubmit} className="space-y-5">
                <div>
                  <label
                    htmlFor="cb-name"
                    className="block text-xs font-bold uppercase tracking-wider text-[#4b647d] mb-1"
                  >
                    Full Name
                  </label>
                  <input
                    id="cb-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Ananya Deshmukh"
                    className="bf-underline-input"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cb-phone"
                    className="block text-xs font-bold uppercase tracking-wider text-[#4b647d] mb-1"
                  >
                    Mobile Number
                  </label>
                  <input
                    id="cb-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98200 11223"
                    className="bf-underline-input font-mono-num"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cb-interest"
                    className="block text-xs font-bold uppercase tracking-wider text-[#4b647d] mb-1"
                  >
                    Product Interest
                  </label>
                  <select
                    id="cb-interest"
                    value={productInterest}
                    onChange={(e) =>
                      setProductInterest(e.target.value as ProductInterest)
                    }
                    className="bf-underline-input"
                  >
                    <option value="Personal Loan">Personal Loan</option>
                    <option value="Business Loan">Business Loan</option>
                    <option value="Insurance Coverage">
                      Insurance Coverage
                    </option>
                    <option value="Existing Loan Support">
                      Existing Loan Support
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="cb-msg"
                    className="block text-xs font-bold uppercase tracking-wider text-[#4b647d] mb-1"
                  >
                    Requirement Note
                  </label>
                  <input
                    id="cb-msg"
                    type="text"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Target amount, tenure, or coverage query"
                    className="bf-underline-input"
                  />
                </div>

                {formError && (
                  <p className="text-xs font-semibold text-[#dc2626]">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 px-6 rounded-full bg-[#062a4e] hover:bg-[#05223e] disabled:opacity-60 text-white text-sm font-bold transition-colors cursor-pointer"
                >
                  {submitting ? 'Submitting...' : 'Request Specialist Callback'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
