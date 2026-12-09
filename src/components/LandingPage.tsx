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
                  onClick={() =>
                    onStartApplication({
                      mode: 'loan',
                      loanType: 'Personal Loan',
                      principalAmount: 500000,
                      interestRateAnnual: 11.49,
                      tenureMonths: 36,
                    })
                  }
                  className="font-bold text-[#8ce0df] hover:text-white underline cursor-pointer"
                >
                  Start Application
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 1b. Light Quick-Metrics Strip */}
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
              <div className="lg:col-span-7 p-7 flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#0f7f8b]">
                    03. Protection &amp; Insurance · Term Life, Health &amp; Loan
                    Shield
                  </p>
                  <h3 className="text-2xl font-bold text-[#05223e]">
                    Comprehensive Family &amp; Repayment Protection
                  </h3>
                  <p className="text-sm text-[#385066] leading-relaxed">
                    Lock in high-sum-assured term life cover, cashless health
                    hospitalization across 10,000+ network hospitals, and Loan
                    Shield riders with instant policy issuance.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('insurance')}
                    className="px-5 py-2.5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    View Insurance Plans
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onStartApplication({
                        mode: 'insurance',
                        insuranceType: 'Health Guard',
                        coverageAmount: 1500000,
                        tenureYears: 5,
                      })
                    }
                    className="px-5 py-2.5 rounded-full border border-[#c5d8e6] text-[#062a4e] hover:bg-[#f4f7fb] text-xs font-bold transition-colors cursor-pointer"
                  >
                    Buy Policy
                  </button>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 3. How Bread Finance Works */}
      <section className="py-14 bg-white">
        <div className="max-w-[1200px] mx-auto px-5 space-y-8">
          <div className="max-w-2xl space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b]">
              Three-Step Digital Journey
            </p>
            <h2 className="text-3xl font-extrabold text-[#05223e] tracking-tight">
              From eligibility check to disbursal without branch queues
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-[#f4f7fb] border border-[#dce7f0] space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#062a4e] text-white flex items-center justify-center">
                <Calculator className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#05223e]">
                1. Configure Amount &amp; Tenure
              </h3>
              <p className="text-sm text-[#385066] leading-relaxed">
                Pick your loan amount, repayment tenure, or insurance cover and
                preview exact monthly EMIs and total interest upfront.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-[#f4f7fb] border border-[#dce7f0] space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#0f7f8b] text-white flex items-center justify-center">
                <FileCheck2 className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#05223e]">
                2. Instant Digital KYC &amp; Verification
              </h3>
              <p className="text-sm text-[#385066] leading-relaxed">
                Complete paperless PAN, Aadhaar e-KYC, income or GST details,
                and bank verification in one guided flow.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-[#f4f7fb] border border-[#dce7f0] space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#062a4e] text-white flex items-center justify-center">
                <Zap className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#05223e]">
                3. Rapid Sanction &amp; Account Credit
              </h3>
              <p className="text-sm text-[#385066] leading-relaxed">
                Once approved, track your sanction status, repayments, and
                policy certificates directly inside your borrower dashboard.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Interactive EMI & Coverage Planner */}
      <section
        id="emi-planner"
        className="py-14 bg-[#f4f7fb] border-t border-b border-[#dce7f0]"
      >
        <div className="max-w-[1200px] mx-auto px-5 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b] mb-1">
                Interactive Repayment Estimator
              </p>
              <h2 className="text-3xl font-extrabold text-[#05223e] tracking-tight">
                Plan your monthly EMI before applying
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calculator')}
              className="text-xs font-bold text-[#0f7f8b] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Open Full Calculator Suite
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <EmiCalculator onProceedWithPreset={onStartApplication} />
        </div>
      </section>

      {/* 5. Why Borrowers Choose Bread Finance + Callback Form */}
      <section className="py-14 bg-white">
        <div className="max-w-[1200px] mx-auto px-5 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b]">
              Why Borrowers Choose Bread Finance
            </p>
            <h2 className="text-3xl font-extrabold text-[#05223e] tracking-tight">
              Transparent terms, bank-grade security, and dedicated support
            </h2>

            <div className="space-y-3.5 text-sm text-[#385066]">
              <div className="p-4 rounded-2xl bg-[#f4f7fb] border border-[#dce7f0] flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#0f7f8b] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-[#05223e]">
                    Upfront Fee &amp; Interest Disclosure
                  </p>
                  <p className="text-xs text-[#4b647d] mt-0.5 leading-relaxed">
                    Every processing charge, APR, and EMI schedule is shown
                    clearly before you submit or sign.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#f4f7fb] border border-[#dce7f0] flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#0f7f8b] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-[#05223e]">
                    Unified Loan &amp; Insurance Dashboard
                  </p>
                  <p className="text-xs text-[#4b647d] mt-0.5 leading-relaxed">
                    Manage active applications, EMI due dates, wallet payouts,
                    and insurance cover from one place.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 bg-[#f4f7fb] border border-[#dce7f0] rounded-[22px] p-6 sm:p-7 space-y-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b]">
                Request Advisory Callback
              </p>
              <h3 className="text-xl font-bold text-[#05223e] mt-0.5">
                Speak with a loan or protection specialist
              </h3>
            </div>

            {submittedRef ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2">
                <p className="text-sm font-bold">
                  Callback request logged ({submittedRef})
                </p>
                <p className="text-xs leading-relaxed">
                  Our team will reach out shortly regarding your{' '}
                  <strong>{productInterest}</strong> inquiry.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmittedRef(null)}
                  className="text-xs font-bold underline cursor-pointer"
                >
                  Send another inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleInquirySubmit} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-[#385066] mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter your name"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#cbd5e1] rounded-xl focus:outline-none focus:border-[#0f7f8b]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#385066] mb-1">
                      Mobile Number
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#cbd5e1] rounded-xl focus:outline-none focus:border-[#0f7f8b]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#385066] mb-1">
                    Product Interest
                  </label>
                  <select
                    value={productInterest}
                    onChange={(e) =>
                      setProductInterest(e.target.value as ProductInterest)
                    }
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#cbd5e1] rounded-xl focus:outline-none focus:border-[#0f7f8b]"
                  >
                    <option value="Personal Loan">Personal Loan</option>
                    <option value="Business Loan">Business Loan</option>
                    <option value="Term Life Insurance">Term Life Insurance</option>
                    <option value="Health Guard">Health Guard</option>
                    <option value="Loan Shield">Loan Shield</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#385066] mb-1">
                    Requirement Note
                  </label>
                  <textarea
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Approximate amount, tenure, or coverage question..."
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#cbd5e1] rounded-xl focus:outline-none focus:border-[#0f7f8b]"
                  />
                </div>

                {formError && (
                  <p className="text-xs font-semibold text-red-600">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-5 rounded-xl bg-[#062a4e] hover:bg-[#0f7f8b] disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold transition-colors cursor-pointer"
                >
                  {submitting ? 'Submitting...' : 'Request Callback'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* 6. FAQ Section */}
      <section className="py-14 bg-[#f4f7fb] border-t border-[#dce7f0]">
        <div className="max-w-[900px] mx-auto px-5 space-y-6">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b]">
              Frequently Asked Questions
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#05223e]">
              Clear answers before you get started
            </h2>
          </div>

          <div className="space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div
                  key={item.q}
                  className="bg-white border border-[#dce7f0] rounded-2xl overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-bold text-sm text-[#05223e] cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#4b647d] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-[#385066] leading-relaxed border-t border-[#f1f5f9] pt-3">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-4 text-xs text-[#4b647d]">
            <span>
              {isAuthenticated
                ? 'Your account session is active.'
                : 'Ready to check your offer or view your borrower portal?'}
            </span>
            <button
              type="button"
              onClick={() =>
                onNavigate(isAuthenticated ? 'dashboard' : 'signin')
              }
              className="font-bold text-[#062a4e] hover:text-[#0f7f8b] underline cursor-pointer"
            >
              {isAuthenticated ? 'Go to Dashboard' : 'Sign in to Portal'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
