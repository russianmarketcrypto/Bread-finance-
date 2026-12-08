import { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import {
  buildYearlyAmortization,
  calculateMonthlyEmi,
  formatINR,
} from '../lib/financeMath';
import type { ApplicationPreset, LoanType } from '../types/finance';

interface EmiCalculatorProps {
  initialPrincipal?: number;
  initialRate?: number;
  initialTenure?: number;
  onApplyWithTerms: (preset: ApplicationPreset) => void;
}

export function EmiCalculator({
  initialPrincipal = 500000,
  initialRate = 11.49,
  initialTenure = 36,
  onApplyWithTerms,
}: EmiCalculatorProps) {
  const [loanType, setLoanType] = useState<LoanType>('Personal Loan');
  const [principal, setPrincipal] = useState(initialPrincipal);
  const [rate, setRate] = useState(initialRate);
  const [tenureMonths, setTenureMonths] = useState(initialTenure);
  const [showSchedule, setShowSchedule] = useState(false);

  const monthlyEmi = useMemo(
    () => calculateMonthlyEmi(principal, rate, tenureMonths),
    [principal, rate, tenureMonths]
  );

  const totalPayable = monthlyEmi * tenureMonths;
  const totalInterest = Math.max(0, totalPayable - principal);
  const principalRatio =
    totalPayable > 0 ? Math.round((principal / totalPayable) * 100) : 100;

  const schedule = useMemo(
    () => buildYearlyAmortization(principal, rate, tenureMonths),
    [principal, rate, tenureMonths]
  );

  return (
    <div className="bg-white border border-[#dce7f0] rounded-[22px] shadow-[0_10px_30px_rgba(6,42,78,0.06)] overflow-hidden">
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left Controls */}
        <div className="lg:col-span-7 p-6 sm:p-8 space-y-7 border-b lg:border-b-0 lg:border-r border-[#dce7f0]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#0f7f8b] mb-1">
                Repayment Estimator
              </p>
              <h3 className="text-2xl font-bold text-[#05223e]">
                Plan your monthly EMI
              </h3>
            </div>
            <div className="inline-flex p-1 rounded-lg bg-[#f4f7fb] border border-[#dce7f0]">
              {(['Personal Loan', 'Business Loan'] as LoanType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => {
                    setLoanType(type);
                    if (type === 'Business Loan' && principal < 500000) {
                      setPrincipal(1200000);
                      setRate(13.25);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    loanType === type
                      ? 'bg-white text-[#05223e] shadow-xs'
                      : 'text-[#4b647d] hover:text-[#05223e]'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          {/* Principal Control */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-4">
              <label
                htmlFor="emi-principal-input"
                className="text-sm font-semibold text-[#062a4e]"
              >
                Loan Amount
              </label>
              <div className="flex items-center gap-1.5 bg-[#f4f7fb] border border-[#dce7f0] rounded-lg px-3 py-1.5">
                <span className="text-xs font-semibold text-[#4b647d]">₹</span>
                <input
                  id="emi-principal-input"
                  type="number"
                  min={50000}
                  max={7500000}
                  step={10000}
                  value={principal}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    if (!Number.isNaN(next)) {
                      setPrincipal(Math.max(50000, Math.min(7500000, next)));
                    }
                  }}
                  className="w-28 bg-transparent text-right text-sm font-bold text-[#05223e] font-mono-num focus:outline-none"
                />
              </div>
            </div>
            <input
              type="range"
              aria-label="Loan amount slider"
              min={50000}
              max={7500000}
              step={25000}
              value={principal}
              onChange={(e) => setPrincipal(Number(e.target.value))}
              className="bf-range"
            />
            <div className="flex justify-between text-xs text-[#4b647d] tabular-nums">
              <span>₹50,000</span>
              <span>₹75,00,000</span>
            </div>
          </div>

          {/* Interest Rate Control */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-4">
              <label
                htmlFor="emi-rate-input"
                className="text-sm font-semibold text-[#062a4e]"
              >
                Annual Interest Rate
              </label>
              <div className="flex items-center gap-1 bg-[#f4f7fb] border border-[#dce7f0] rounded-lg px-3 py-1.5">
                <input
                  id="emi-rate-input"
                  type="number"
                  min={8.5}
                  max={24}
                  step={0.25}
                  value={rate}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    if (!Number.isNaN(next)) {
                      setRate(Math.max(8.5, Math.min(24, next)));
                    }
                  }}
                  className="w-16 bg-transparent text-right text-sm font-bold text-[#05223e] font-mono-num focus:outline-none"
                />
                <span className="text-xs font-semibold text-[#4b647d]">
                  % p.a.
                </span>
              </div>
            </div>
            <input
              type="range"
              aria-label="Annual interest rate slider"
              min={8.5}
              max={24}
              step={0.25}
              value={rate}
              onChange={(e) => setRate(Number(e.target.value))}
              className="bf-range"
            />
            <div className="flex justify-between text-xs text-[#4b647d] tabular-nums">
              <span>8.50%</span>
              <span>24.00%</span>
            </div>
          </div>

          {/* Tenure Control */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-4">
              <label
                htmlFor="emi-tenure-input"
                className="text-sm font-semibold text-[#062a4e]"
              >
                Repayment Tenure
              </label>
              <div className="flex items-center gap-1.5 bg-[#f4f7fb] border border-[#dce7f0] rounded-lg px-3 py-1.5">
                <input
                  id="emi-tenure-input"
                  type="number"
                  min={6}
                  max={84}
                  step={3}
                  value={tenureMonths}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    if (!Number.isNaN(next)) {
                      setTenureMonths(Math.max(6, Math.min(84, next)));
                    }
                  }}
                  className="w-14 bg-transparent text-right text-sm font-bold text-[#05223e] font-mono-num focus:outline-none"
                />
                <span className="text-xs font-semibold text-[#4b647d]">
                  months
                </span>
              </div>
            </div>
            <input
              type="range"
              aria-label="Repayment tenure slider"
              min={6}
              max={84}
              step={3}
              value={tenureMonths}
              onChange={(e) => setTenureMonths(Number(e.target.value))}
              className="bf-range"
            />
            <div className="flex justify-between text-xs text-[#4b647d] tabular-nums">
              <span>6 months</span>
              <span>84 months (7 yrs)</span>
            </div>
          </div>
        </div>

        {/* Right Output Panel */}
        <div className="lg:col-span-5 bg-[#f4f7fb] p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#4b647d]">
                Estimated Monthly EMI
              </p>
              <p className="text-4xl font-extrabold text-[#062a4e] font-mono-num mt-1">
                {formatINR(monthlyEmi)}
              </p>
              <p className="text-xs text-[#4b647d] mt-1 tabular-nums">
                For {tenureMonths} monthly installments at {rate.toFixed(2)}% p.a.
              </p>
            </div>

            {/* Principal vs Interest Bar */}
            <div className="space-y-2 pt-2">
              <div className="h-2.5 w-full rounded-full bg-[#dce7f0] overflow-hidden flex">
                <div
                  className="bg-[#062a4e] transition-all duration-200"
                  style={{ width: `${principalRatio}%` }}
                />
                <div
                  className="bg-[#0f7f8b] transition-all duration-200"
                  style={{ width: `${100 - principalRatio}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-[#4b647d]">
                <span>Principal ({principalRatio}%)</span>
                <span>Interest ({100 - principalRatio}%)</span>
              </div>
            </div>

            <dl className="divide-y divide-[#dce7f0] border-t border-b border-[#dce7f0]">
              <div className="py-3 flex items-center justify-between text-sm">
                <dt className="text-[#4b647d]">Principal Amount</dt>
                <dd className="font-bold text-[#05223e] font-mono-num">
                  {formatINR(principal)}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between text-sm">
                <dt className="text-[#4b647d]">Total Interest</dt>
                <dd className="font-bold text-[#0f7f8b] font-mono-num">
                  {formatINR(totalInterest)}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between text-sm">
                <dt className="font-semibold text-[#05223e]">Total Payable</dt>
                <dd className="font-extrabold text-[#05223e] font-mono-num">
                  {formatINR(totalPayable)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={() =>
                onApplyWithTerms({
                  mode: 'loan',
                  loanType,
                  principalAmount: principal,
                  interestRateAnnual: rate,
                  tenureMonths,
                })
              }
              className="w-full py-3.5 px-6 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-[0_6px_16px_rgba(15,127,139,0.24)] cursor-pointer"
            >
              Apply with These Terms
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowSchedule((prev) => !prev)}
              className="w-full py-2 text-xs font-semibold text-[#062a4e] hover:text-[#0f7f8b] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              {showSchedule
                ? 'Hide Yearly Amortization'
                : 'View Yearly Amortization'}
              {showSchedule ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      {showSchedule && (
        <div className="border-t border-[#dce7f0] bg-white px-6 sm:px-8 py-6 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[520px]">
            <thead>
              <tr className="border-b border-[#dce7f0] text-xs font-bold uppercase tracking-wider text-[#4b647d]">
                <th className="py-2.5 pr-4">Year</th>
                <th className="py-2.5 px-4 text-right">Principal Paid</th>
                <th className="py-2.5 px-4 text-right">Interest Paid</th>
                <th className="py-2.5 pl-4 text-right">Closing Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef4f8] text-sm">
              {schedule.map((row) => (
                <tr key={row.year} className="hover:bg-[#f8fbfd]">
                  <td className="py-2.5 pr-4 font-semibold text-[#05223e]">
                    Year {row.year}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono-num text-[#05223e]">
                    {formatINR(row.principalPaid)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono-num text-[#0f7f8b]">
                    {formatINR(row.interestPaid)}
                  </td>
                  <td className="py-2.5 pl-4 text-right font-mono-num font-semibold text-[#062a4e]">
                    {formatINR(row.endingBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
