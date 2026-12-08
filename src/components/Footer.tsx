import type { AppRoute } from '../types/finance';

interface FooterProps {
  onNavigate: (route: AppRoute) => void;
  onOpenCookieSettings: () => void;
  onOpenInstallApp: () => void;
  onOpenPrivacy: () => void;
}

export function Footer({
  onNavigate,
  onOpenCookieSettings,
  onOpenInstallApp,
  onOpenPrivacy,
}: FooterProps) {
  return (
    <footer className="bg-[#062a4e] text-white/85 border-t border-white/10 mt-auto">
      <div className="max-w-[1200px] mx-auto px-5 py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-white/15">
          <div className="md:col-span-5 space-y-3">
            <div className="text-lg font-extrabold text-white tracking-tight">
              Bread <span className="font-normal text-[#dbeafe]">Finance</span>
            </div>
            <p className="text-sm text-white/75 max-w-md leading-relaxed">
              Bread Finance Credit Co. Ltd. is an RBI-registered non-banking
              financial institution providing transparent personal loans,
              business credit lines, and digital insurance protection across
              India.
            </p>
            <p className="text-xs text-white/60 font-mono-num">
              CIN: U65929MH2021PLC364812 · RBI CoR: N-13.02418
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <h3 className="text-xs font-bold tracking-wider uppercase text-[#8ce0df]">
              Products
            </h3>
            <ul className="space-y-2 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('personal-loans')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Personal Loans
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('business-loans')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Business Loans
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('insurance')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Insurance Coverage
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('calculator')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  EMI Calculator
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-2.5">
            <h3 className="text-xs font-bold tracking-wider uppercase text-[#8ce0df]">
              Customer Support &amp; Grievance
            </h3>
            <p className="text-sm text-white/80">
              Regd. Office: Level 9, One BKC Tower, Bandra Kurla Complex, Mumbai
              400051
            </p>
            <p className="text-sm text-white/80 font-mono-num">
              1800-209-4480 (Mon–Sat, 9 AM – 7 PM IST)
            </p>
            <p className="text-sm text-white/80">
              care@breadfinance.in · grievance@breadfinance.in
            </p>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-white/65">
          <p>
            © {new Date().getFullYear()} Bread Finance Credit Co. Ltd. All
            rights reserved.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="hover:text-white underline cursor-pointer"
            >
              Admin Panel
            </button>
            <button
              type="button"
              onClick={onOpenInstallApp}
              className="hover:text-white underline cursor-pointer"
            >
              Get Mobile App
            </button>
            <button
              type="button"
              onClick={onOpenCookieSettings}
              className="hover:text-white underline cursor-pointer"
            >
              Cookie Settings
            </button>
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="hover:text-white underline cursor-pointer"
            >
              Privacy Policy
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
