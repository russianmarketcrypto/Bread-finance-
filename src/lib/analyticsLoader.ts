export interface ConsentPreferences {
  essential: true;
  analytics: boolean;
  personalization: boolean;
  decidedAt: string;
}

const CONSENT_KEY = 'bf_cookie_consent_v1';
let analyticsInitialized = false;

export function getStoredConsent(): ConsentPreferences | null {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ConsentPreferences;
  } catch {
    return null;
  }
}

export function loadAnalyticsIfConsented(prefs: ConsentPreferences): void {
  if (!prefs.analytics || analyticsInitialized) return;
  analyticsInitialized = true;

  // Initializes privacy-safe first-party session metrics only after explicit consent
  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).__bfAnalyticsEnabled = true;
  }
}

export function saveConsentAndApply(
  analytics: boolean,
  personalization: boolean
): ConsentPreferences {
  const prefs: ConsentPreferences = {
    essential: true,
    analytics,
    personalization,
    decidedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors in restricted environments
  }

  if (analytics) {
    loadAnalyticsIfConsented(prefs);
  } else if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).__bfAnalyticsEnabled = false;
  }

  return prefs;
}
