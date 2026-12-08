import { ArrowRight, Check, FileText, Shield } from 'lucide-react';
import { EmiCalculator } from './EmiCalculator';
import { formatINR } from '../lib/financeMath';
import type { ApplicationPreset } from '../types/finance';

interface ProductPageProps {
  product: 'personal-loans' | 'business-loans' | 'insurance' | 'calculator';
  onStartApplication: (preset: ApplicationPreset) => void;
}

const INSURANCE_PLANS = [
  {
    name: 'Bread Term Life Shield',
    category: 'Term Life' as const,
    sumInsured: 10000000,
    annualPremium: 13500,
    highlight: 'Pure protection up to age 75 with accidental rider option.',
  },
  {
    name: 'Bread Health Guard Family',
    category: 'Health Guard' as const,
    sumInsured: 1000000,
    annualPremium: 14500,
    highlight: 'Cashless hospitalization at 10,000+ hospitals and zero room-rent cap.',
  },
  {
    name: 'Bread Loan Shield Cover',
    category: 'Loan Shield' as const,
    sumInsured: 1500000,
    annualPremium: 4200,
    highlight: 'Protects active loan EMIs and clears outstanding principal during emergencies.',
  },
  {
    name: 'Bread MSME Asset Protect',
    category: 'Business Asset' as const,
    sumInsured: 5000000,
    annualPremium: 21000,
    highlight: 'Covers commercial inventory, equipment, and workspace interruption.',
  },
];

export function ProductPages({
  product,
  onStartApplication,
}: ProductPageProps) {
  if (product === 'calculator') {
    return (
      <section className="py-12 sm:py-16 bg-[#f4f7fb] min-h-[75vh] animate-page-fade">
        <div className="max-w-[1200px] mx-auto px-5 space-y-8">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b]">
              Interactive Planner
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#05223e]">
              EMI &amp; Amortization Calculator
            </h1>
            <p className="text-sm sm:text-base text-[#385066]">
              Model monthly installments, total interest cost, and year-by-year
              principal paydown before starting your digital application.
            </p>
          </div>
          <EmiCalculator onApplyWithTerms={onStartApplication} />
        </div>
      </section>
    );
  }

  if (product === 'insurance') {
    return (
      <section className="py-12 sm:py-16 bg-white animate-page-fade">
        <div className="max-w-[1200px] mx-auto px-5 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b]">
                Bread Finance Protection · Instant Digital Policy
              </p>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-[#05223e]">
                Comprehensive Life, Health &amp; Business Protection
              </h1>
              <p className="text-base text-[#385066] max-w-2xl leading-relaxed">
                Issue digital insurance coverage in minutes with transparent
                annual premiums, instant nominee designation, and 24x7 cashless
                claim assistance.
              </p>
            </div>
            <div className="lg:col-span-5 rounded-[22px] overflow-hidden border border-[#dce7f0] h-64">
              <img
                src="/src/assets/images/insurance_protection_1796755949853.jpg"
                alt="Family protected by Bread Finance insurance coverage"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {INSURANCE_PLANS.map((plan) => (
              <div
                key={plan.name}
                className="border border-[#dce7f0] rounded-[20px] p-7 bg-[#f4f7fb] flex flex-col justify-between gap-6"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold text-[#0f7f8b]">
                    <span>{plan.category}</span>
                    <span>Instant e-Policy</span>
                  </div>
                  <h2 className="text-xl font-bold text-[#05223e]">
                    {plan.name}
                  </h2>
                  <p className="text-sm text-[#385066]">{plan.highlight}</p>
                </div>

                <div className="border-t border-[#dce7f0] pt-4 flex items-end justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-[#4b647d]">
                      Cover:{' '}
                      <span className="font-mono-num font-bold text-[#05223e]">
                        {formatINR(plan.sumInsured)}
                      </span>
                    </p>
                    <p className="text-lg font-extrabold text-[#062a4e] font-mono-num">
                      {formatINR(plan.annualPremium)}
                      <span className="text-xs font-medium text-[#4b647d]">
                        {' '}
                        / year
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onStartApplication({
                        mode: 'insurance',
                        coverageCategory: plan.category,
                        planName: plan.name,
                        sumInsured: plan.sumInsured,
                      })
                    }
                    className="px-5 py-2.5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    Select Plan
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  const isBusiness = product === 'business-loans';

  return (
    <section className="py-12 sm:py-16 bg-white animate-page-fade">
      <div className="max-w-[1200px] mx-auto px-5 space-y-12">
        {/* Product Header Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b]">
              {isBusiness
                ? 'MSME Working Capital & Term Credit'
                : 'Unsecured Consumer Credit'}
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#05223e]">
              {isBusiness
                ? 'Business Loans up to ₹75 Lakhs with GST-Fast Underwriting'
                : 'Personal Loans up to ₹25 Lakhs in 15 Minutes'}
            </h1>
            <p className="text-base text-[#385066] leading-relaxed">
              {isBusiness
                ? 'Scale inventory, bridge receivable cycles, or purchase machinery without pledging property. Tailored for proprietors, partnerships, and private limited firms.'
                : 'Finance home renovations, weddings, higher education, or medical expenses with fixed monthly EMIs and zero hidden foreclosure fees after 6 months.'}
            </p>

            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() =>
                  onStartApplication({
                    mode: 'loan',
                    loanType: isBusiness ? 'Business Loan' : 'Personal Loan',
                    principalAmount: isBusiness ? 1500000 : 500000,
                    interestRateAnnual: isBusiness ? 13.25 : 10.99,
                    tenureMonths: isBusiness ? 48 : 36,
                  })
                }
                className="px-7 py-3.5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                {isBusiness
                  ? 'Apply for Business Loan'
                  : 'Apply for Personal Loan'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-[22px] overflow-hidden border border-[#dce7f0] h-72 sm:h-80">
            <img
              src={
                isBusiness
                  ? '/src/assets/images/business_loan_growth_1796755951572.jpg'
                  : '/src/assets/images/personal_loan_lifestyle_1796755949732.jpg'
              }
              alt={
                isBusiness
                  ? 'Business owner reviewing working capital growth'
                  : 'Couple planning home improvements with personal loan'
              }
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {/* Terms & Eligibility Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 border border-[#dce7f0] rounded-[20px] p-7 bg-[#f4f7fb]">
            <h2 className="text-xl font-bold text-[#05223e] mb-4 flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#0f7f8b]" />
              Schedule of Charges &amp; Terms
            </h2>
            <dl className="divide-y divide-[#dce7f0] text-sm">
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#4b647d]">Loan Amount Range</dt>
                <dd className="font-bold text-[#05223e] font-mono-num">
                  {isBusiness ? '₹1,00,000 – ₹75,00,000' : '₹50,000 – ₹25,00,000'}
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#4b647d]">Indicative Interest Rate</dt>
                <dd className="font-bold text-[#0f7f8b] font-mono-num">
                  {isBusiness ? '12.75% – 19.50% p.a.' : '10.49% – 16.50% p.a.'}
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#4b647d]">Repayment Tenure</dt>
                <dd className="font-bold text-[#05223e] font-mono-num">
                  {isBusiness ? '12 – 60 Months' : '6 – 60 Months'}
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#4b647d]">Processing Fee</dt>
                <dd className="font-bold text-[#05223e] font-mono-num">
                  1.00% – 2.00% + GST
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#4b647d]">Collateral Requirement</dt>
                <dd className="font-bold text-[#05223e]">None (Unsecured)</dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-5 border border-[#dce7f0] rounded-[20px] p-7 bg-white space-y-4">
            <h2 className="text-xl font-bold text-[#05223e] flex items-center gap-2">
              <Shield className="w-5 h-5 text-[#0f7f8b]" />
              Eligibility Checklist
            </h2>
            <ul className="space-y-3 text-sm text-[#385066]">
              {(isBusiness
                ? [
                    'Minimum 2 years of business vintage with active GSTIN or Udyam registration.',
                    'Annual business turnover of at least ₹12,00,000.',
                    'Last 6 months primary current account statement.',
                    'Applicant age between 23 and 65 years with valid PAN.',
                  ]
                : [
                    'Salaried or self-employed Indian resident aged 21 to 60 years.',
                    'Minimum net monthly income of ₹22,000.',
                    'Active PAN card and Aadhaar-linked mobile number for e-KYC.',
                    'Healthy repayment track record (CIBIL 700+ preferred).',
                  ]
              ).map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0f7f8b] shrink-0 mt-0.5" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <EmiCalculator
          initialPrincipal={isBusiness ? 1500000 : 500000}
          initialRate={isBusiness ? 13.25 : 10.99}
          initialTenure={isBusiness ? 48 : 36}
          onApplyWithTerms={onStartApplication}
        />
      </div>
    </section>
  );
}
