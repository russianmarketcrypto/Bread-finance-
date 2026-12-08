import { useState } from 'react';
import { Menu, ShieldCheck, X } from 'lucide-react';
import type { AppRoute } from '../types/finance';

interface NavbarProps {
  currentRoute: AppRoute;
  isAuthenticated: boolean;
  onNavigate: (route: AppRoute) => void;
}

const NAV_ITEMS: { route: AppRoute; label: string }[] = [
  { route: 'home', label: 'Home' },
  { route: 'personal-loans', label: 'Personal Loans' },
  { route: 'business-loans', label: 'Business Loans' },
  { route: 'insurance', label: 'Insurance' },
  { route: 'calculator', label: 'Calculator' },
];

export function Navbar({
  currentRoute,
  isAuthenticated,
  onNavigate,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (route: AppRoute) => {
    onNavigate(route);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 bg-[#062a4e] text-white border-b border-white/10 shadow-[0_4px_18px_rgba(6,42,78,0.18)]">
      <div className="max-w-[1200px] mx-auto px-5 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('home')}
          className="inline-flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8ce0df] rounded-md"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="32" height="32" rx="8" fill="#0f7f8b" />
            <path
              d="M9 9.5h8.5a4.2 4.2 0 0 1 0 8.4H9V9.5Zm0 8.4h9.5a4.3 4.3 0 0 1 0 8.6H9v-8.6Z"
              stroke="#ffffff"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          </svg>
          <span className="text-[1.15rem] font-extrabold tracking-tight text-white">
            Bread <span className="font-normal text-[#dbeafe]">Finance</span>
          </span>
        </button>

        {/* Zone 2: 5 Single-line Nav Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-6"
        >
          {NAV_ITEMS.map((item) => {
            const active = currentRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleSelect(item.route)}
                className={`text-sm font-semibold whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'text-white border-[#8ce0df]'
                    : 'text-white/85 border-transparent hover:text-white hover:border-white/40'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Admin Link + Primary Action */}
        <div className="flex items-center gap-3.5 shrink-0">
          <button
            type="button"
            onClick={() => handleSelect('admin')}
            className={`hidden sm:inline-flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shrink-0 py-1.5 transition-colors cursor-pointer ${
              currentRoute === 'admin'
                ? 'text-[#8ce0df] underline underline-offset-4'
                : 'text-white/80 hover:text-[#8ce0df]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#8ce0df]" />
            Admin
          </button>

          <button
            type="button"
            onClick={() =>
              handleSelect(isAuthenticated ? 'dashboard' : 'signin')
            }
            className="px-4 py-2 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white text-xs sm:text-sm font-semibold border border-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8ce0df]"
          >
            {isAuthenticated ? 'Customer Portal' : 'Sign In'}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="lg:hidden inline-flex items-center justify-center p-2 rounded-lg text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden bg-white text-[#062a4e] border-t border-[#dce7f0] px-5 py-4 shadow-lg">
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active = currentRoute === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleSelect(item.route)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#e6f4f6] text-[#0a636d]'
                      : 'text-[#062a4e] hover:bg-[#f4f7fb]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleSelect('apply')}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#0f7f8b] hover:bg-[#e6f4f6] transition-colors cursor-pointer"
            >
              Apply for Credit or Cover
            </button>
            <button
              type="button"
              onClick={() => handleSelect('admin')}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#062a4e] hover:bg-[#f4f7fb] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#0f7f8b]" />
              Admin Command Center
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
