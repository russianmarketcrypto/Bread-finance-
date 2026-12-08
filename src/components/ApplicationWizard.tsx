import { useEffect, useState, type ChangeEvent } from 'react';
import { signInWithPopup } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Download,
  Eye,
  EyeOff,
  FileText,
  Landmark,
  Lock,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  calculateMonthlyEmi,
  estimateAnnualPremium,
  FIELD_LIMITS,
  formatINR,
  generateCode,
} from '../lib/financeMath';
import { auth, googleProvider } from '../lib/firebase';
import {
  createOrUpdateLocalSessionUser,
} from '../services/localPortalService';
import {
  savePortalDossier,
  savePortalProfile,
  submitPortalLoan,
  submitPortalPolicy,
} from '../services/portalService';
import type {
  ApplicationPreset,
  CoverageCategory,
  CustomerProfile,
  EmploymentType,
  LoanType,
  PortalUser,
  UploadedDocPreview,
} from '../types/finance';

interface ApplicationWizardProps {
  user: PortalUser | null;
  profile: CustomerProfile | null;
  preset: ApplicationPreset;
  onCompleted: (localSession?: PortalUser) => Promise<void>;
  onOpenInstallApp?: () => void;
  onCancel: () => void;
}

type DocSlotKey =
  | 'clientAadhaarFront'
  | 'clientAadhaarBack'
  | 'clientPanDoc'
  | 'nomineeAadhaarFront'
  | 'faceVerification';

const QUICK_LOAN_AMOUNTS = [
  { value: 100000, label: '1L' },
  { value: 150000, label: '1.5L' },
  { value: 200000, label: '2L' },
  { value: 250000, label: '2.5L' },
  { value: 300000, label: '3L' },
  { value: 350000, label: '3.5L' },
  { value: 400000, label: '4L' },
  { value: 450000, label: '4.5L' },
  { value: 500000, label: '5L' },
];

const DROPDOWN_AMOUNTS = [
  { value: 100000, label: '₹1,00,000 (1 Lakh)' },
  { value: 150000, label: '₹1,50,000 (1.5 Lakhs)' },
  { value: 200000, label: '₹2,00,000 (2 Lakhs)' },
  { value: 250000, label: '₹2,50,000 (2.5 Lakhs)' },
  { value: 300000, label: '₹3,00,000 (3 Lakhs)' },
  { value: 350000, label: '₹3,50,000 (3.5 Lakhs)' },
  { value: 400000, label: '₹4,00,000 (4 Lakhs)' },
  { value: 450000, label: '₹4,50,000 (4.5 Lakhs)' },
  { value: 500000, label: '₹5,00,000 (5 Lakhs)' },
];

const TENURE_OPTIONS = [9, 12, 24, 36, 42, 48];

function extractCityFromAddress(address: string, fallbackCity: string): string {
  if (fallbackCity.trim().length >= FIELD_LIMITS.CITY_MIN) {
    return fallbackCity.trim().slice(0, FIELD_LIMITS.CITY_MAX);
  }
  const parts = address
    .split(/[,\n]+/)
    .map((p) => p.replace(/\b\d{6}\b/g, '').trim())
    .filter((p) => p.length >= 2);
  if (parts.length >= 2) {
    return parts[parts.length - 1].slice(0, FIELD_LIMITS.CITY_MAX);
  }
  if (parts.length === 1) {
    return parts[0].slice(0, FIELD_LIMITS.CITY_MAX);
  }
  return 'Bengaluru';
}

function readAndCompressDocument(file: File): Promise<UploadedDocPreview> {
  return new Promise((resolve, reject) => {
    const isPdf =
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf');
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read uploaded file.'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      if (isPdf || !file.type.startsWith('image/')) {
        resolve({ fileName: file.name, dataUrl: rawUrl, isPdf: true });
        return;
      }

      const img = new Image();
      img.onerror = () =>
        resolve({ fileName: file.name, dataUrl: rawUrl, isPdf: false });
      img.onload = () => {
        const maxSide = 640;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ fileName: file.name, dataUrl: rawUrl, isPdf: false });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve({
          fileName: file.name,
          dataUrl: canvas.toDataURL('image/jpeg', 0.72),
          isPdf: false,
        });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

function maskAadhaar(digits: string): string {
  const clean = digits.replace(/\D/g, '');
  if (clean.length < 4) return clean;
  return `XXXX-XXXX-${clean.slice(-4)}`;
}

function maskAccountNumber(acc: string): string {
  const clean = acc.trim();
  if (clean.length <= 4) return clean;
  return `${'X'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

export function ApplicationWizard({
  user,
  profile,
  preset,
  onCompleted,
  onOpenInstallApp,
  onCancel,
}: ApplicationWizardProps) {
  const [step, setStep] = useState(1);
  const [mode, setMode] = useState<'loan' | 'insurance'>(preset.mode);

  // Step 1: Contact & Identity
  const [fullName, setFullName] = useState(
    profile?.fullName || user?.displayName || ''
  );
  const [email, setEmail] = useState(profile?.email || user?.email || '');
  const [emailInvalidAlert, setEmailInvalidAlert] = useState(false);
  const [phone, setPhone] = useState(profile?.phone || '');
  const [dob, setDob] = useState('');
  const [address, setAddress] = useState(profile?.city || '');

  // Step 2: KYC, Loan & Bank
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [panMasked, setPanMasked] = useState(profile?.panMasked || '');
  const [employmentType, setEmploymentType] = useState<EmploymentType>(
    profile?.employmentType || 'Salaried'
  );
  const [monthlyIncome, setMonthlyIncome] = useState<string>(
    profile?.monthlyIncome ? String(profile.monthlyIncome) : ''
  );

  // Loan configuration
  const [loanType, setLoanType] = useState<LoanType>(
    preset.loanType || 'Personal Loan'
  );
  const [purpose, setPurpose] = useState('Personal Milestone & Consolidation');
  const [principalAmount, setPrincipalAmount] = useState<number>(
    preset.principalAmount || 200000
  );
  const [interestRateAnnual] = useState<number>(
    preset.interestRateAnnual || 11.9
  );
  const [tenureMonths, setTenureMonths] = useState<number>(
    preset.tenureMonths || 24
  );

  // Insurance configuration (when mode === 'insurance')
  const [coverageCategory, setCoverageCategory] = useState<CoverageCategory>(
    preset.coverageCategory || 'Health Guard'
  );
  const [planName, setPlanName] = useState(
    preset.planName || 'Bread Health Guard Family'
  );
  const [sumInsured, setSumInsured] = useState<number>(
    preset.sumInsured || 1000000
  );

  // Bank Account details
  const [bankName, setBankName] = useState('');
  const [bankAcc, setBankAcc] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');

  // Step 3: Documents, Nominee & Selfie
  const [nomineeName, setNomineeName] = useState('');
  const [nomineePhone, setNomineePhone] = useState('');
  const [docs, setDocs] = useState<
    Partial<Record<DocSlotKey, UploadedDocPreview>>
  >({});
  const [previewModalDoc, setPreviewModalDoc] = useState<{
    title: string;
    doc: UploadedDocPreview;
  } | null>(null);

  // Step 4: Portal Security & Submit
  const [portalPassword, setPortalPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);

  // Submission & Auth state
  const [authLoading, setAuthLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [assignedClientId, setAssignedClientId] = useState('BF-1042');
  const [submittedLocalSession, setSubmittedLocalSession] = useState<
    PortalUser | undefined
  >(undefined);

  useEffect(() => {
    if (user) {
      if (!fullName && user.displayName) setFullName(user.displayName);
      if (!email && user.email) setEmail(user.email);
    }
    if (profile) {
      if (profile.fullName) setFullName(profile.fullName);
      if (profile.email) setEmail(profile.email);
      if (profile.phone) setPhone(profile.phone);
      if (profile.city && !address) setAddress(profile.city);
      if (profile.employmentType) setEmploymentType(profile.employmentType);
      if (profile.monthlyIncome && !monthlyIncome) {
        setMonthlyIncome(String(profile.monthlyIncome));
      }
      if (profile.panMasked) setPanMasked(profile.panMasked);
    }
  }, [user, profile]);

  const checklistSteps = [
    {
      id: 1,
      title: 'Contact & Identity',
      subtitle: 'Name, Phone, DOB, Address',
    },
    {
      id: 2,
      title: mode === 'loan' ? 'KYC, Loan & Bank' : 'KYC, Policy & Bank',
      subtitle:
        mode === 'loan'
          ? 'Aadhaar, PAN, Amount, Bank A/c'
          : 'Aadhaar, PAN, Cover, Bank A/c',
    },
    {
      id: 3,
      title: 'Documents & Selfie',
      subtitle: 'KYC Docs & Client Selfie',
    },
    {
      id: 4,
      title: 'Portal Security',
      subtitle: 'Create Login Password',
    },
  ];

  const monthlyEmi = calculateMonthlyEmi(
    principalAmount,
    interestRateAnnual,
    tenureMonths
  );
  const annualPremium = estimateAnnualPremium(coverageCategory, sumInsured);

  const amountSelectOptions = DROPDOWN_AMOUNTS.some(
    (opt) => opt.value === principalAmount
  )
    ? DROPDOWN_AMOUNTS
    : [
        ...DROPDOWN_AMOUNTS,
        {
          value: principalAmount,
          label: `${formatINR(principalAmount)} (Selected)`,
        },
      ].sort((a, b) => a.value - b.value);

  const tenureSelectOptions = TENURE_OPTIONS.includes(tenureMonths)
    ? TENURE_OPTIONS
    : [...TENURE_OPTIONS, tenureMonths].sort((a, b) => a - b);

  const handleSignInInline = async () => {
    setError('');
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user.displayName && !fullName) {
        setFullName(cred.user.displayName);
      }
      if (cred.user.email) {
        setEmail(cred.user.email);
        setEmailInvalidAlert(false);
      }
    } catch {
      setError(
        'Google Sign-In could not complete. No problem — fill in your details below and click Continue.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDocUpload = async (
    event: ChangeEvent<HTMLInputElement>,
    slot: DocSlotKey
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const uploaded = await readAndCompressDocument(file);
      setDocs((prev) => ({ ...prev, [slot]: uploaded }));
    } catch {
      setError('Could not process the selected file. Please choose another image or PDF.');
    }
  };

  const validateEmailFormat = (val: string) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());

  const validateStep = (targetStep: number): boolean => {
    setError('');
    if (targetStep === 1) {
      if (fullName.trim().length < FIELD_LIMITS.FULL_NAME_MIN) {
        setError('Please enter your full legal name as on your Aadhaar card.');
        return false;
      }
      if (!validateEmailFormat(email)) {
        setEmailInvalidAlert(true);
        setError('Please enter a valid Email ID (e.g. name@gmail.com).');
        return false;
      }
      setEmailInvalidAlert(false);
      if (!/^[+\d\s-]{7,20}$/.test(phone.trim())) {
        setError('Please enter a valid 10-digit Aadhaar-linked mobile number.');
        return false;
      }
      if (!dob) {
        setError('Please enter your Date of Birth.');
        return false;
      }
      if (address.trim().length < 4) {
        setError('Please enter your residential address and place.');
        return false;
      }
    }

    if (targetStep === 2) {
      const cleanAadhaar = aadhaarNumber.replace(/\D/g, '');
      if (cleanAadhaar.length !== 12) {
        setError('Please enter a valid 12-digit Aadhaar number.');
        return false;
      }
      const cleanPan = panMasked.trim().toUpperCase();
      if (
        cleanPan.length < FIELD_LIMITS.PAN_MIN ||
        cleanPan.length > FIELD_LIMITS.PAN_MAX
      ) {
        setError('Please enter a valid PAN Card number (e.g. ABCDE1234F).');
        return false;
      }
      const numericIncome = Number(monthlyIncome);
      if (!Number.isFinite(numericIncome) || numericIncome < 10000) {
        setError('Minimum monthly take-home income of ₹10,000 is required.');
        return false;
      }
      if (bankName.trim().length < 2) {
        setError('Please enter your Disbursement Bank Name.');
        return false;
      }
      if (bankAcc.trim().length < 6) {
        setError('Please enter a valid Bank Account Number.');
        return false;
      }
      if (bankIfsc.trim().length < 8) {
        setError('Please enter a valid Bank IFSC Code (e.g. SBIN0001234).');
        return false;
      }
    }

    if (targetStep === 3) {
      if (!docs.clientAadhaarFront) {
        setError('Please upload your Client Aadhaar Front Side document.');
        return false;
      }
      if (!docs.clientAadhaarBack) {
        setError('Please upload your Client Aadhaar Back Side document.');
        return false;
      }
      if (!docs.clientPanDoc) {
        setError('Please upload your Client PAN Card or supporting ID document.');
        return false;
      }
      if (nomineeName.trim().length < FIELD_LIMITS.NOMINEE_MIN) {
        setError('Please enter the Nominee full legal name.');
        return false;
      }
      if (!/^[+\d\s-]{7,20}$/.test(nomineePhone.trim())) {
        setError('Please enter a valid Nominee contact number.');
        return false;
      }
      if (!docs.nomineeAadhaarFront) {
        setError('Please upload your Nominee Aadhaar Front Side document.');
        return false;
      }
      if (!docs.faceVerification) {
        setError(
          'Client Selfie Photo is required! Please upload a clear selfie photo before continuing.'
        );
        return false;
      }
    }

    return true;
  };

  const handleNext = (nextTarget: number) => {
    if (nextTarget < step) {
      setError('');
      setStep(nextTarget);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (validateStep(step)) {
      setStep(nextTarget);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSubmitRegistration = async () => {
    setError('');
    if (portalPassword.length < 6) {
      setError('Portal password must be at least 6 characters.');
      return;
    }
    if (portalPassword !== confirmPassword) {
      setError('Passwords do not match. Please re-type your confirmation password.');
      return;
    }

    setSubmitting(true);
    try {
      let localSession: PortalUser | undefined;
      if (!auth.currentUser) {
        localSession = createOrUpdateLocalSessionUser({
          fullName,
          email,
          phone,
        });
      }

      const derivedCity = extractCityFromAddress(address, profile?.city || '');
      const numericIncome = Math.max(10000, Math.round(Number(monthlyIncome) || 45000));

      await savePortalProfile({
        fullName,
        email: email || auth.currentUser?.email || '',
        phone,
        city: derivedCity,
        employmentType,
        monthlyIncome: numericIncome,
        panMasked: panMasked.trim().toUpperCase(),
        kycStatus: 'Verified',
      });

      if (mode === 'loan') {
        await submitPortalLoan({
          loanType,
          purpose,
          principalAmount,
          interestRateAnnual,
          tenureMonths,
        });
      } else {
        await submitPortalPolicy({
          planName,
          coverageCategory,
          sumInsured,
          nomineeName,
        });
      }

      const generatedClientId = generateCode('BF');
      await savePortalDossier({
        userId: auth.currentUser?.uid || localSession?.uid || user?.uid || 'LOCAL-USER',
        clientCode: generatedClientId,
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        dob,
        address: address.trim(),
        aadhaarMasked: maskAadhaar(aadhaarNumber),
        panNumber: panMasked.trim().toUpperCase(),
        bankName: bankName.trim(),
        bankAccountMasked: maskAccountNumber(bankAcc),
        bankIfsc: bankIfsc.trim().toUpperCase(),
        nomineeName: nomineeName.trim(),
        nomineePhone: nomineePhone.trim(),
        documents: {
          clientAadhaarFront: docs.clientAadhaarFront,
          clientAadhaarBack: docs.clientAadhaarBack,
          clientPanDoc: docs.clientPanDoc,
          nomineeAadhaarFront: docs.nomineeAadhaarFront,
          faceVerification: docs.faceVerification,
        },
        submittedAtIso: new Date().toISOString(),
      });

      setAssignedClientId(generatedClientId);
      setSubmittedLocalSession(localSession);
      setSubmittedSuccess(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not complete registration. Please verify your details.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderDocUploadRow = (
    id: string,
    label: string,
    hint: string,
    slot: DocSlotKey,
    emptyText = 'No file chosen'
  ) => {
    const uploaded = docs[slot];
    return (
      <div className="space-y-2">
        <label
          htmlFor={id}
          className="flex flex-wrap items-center justify-between gap-2 text-[0.84rem] font-bold text-[#062a4e]"
        >
          <span>{label}</span>
          <span className="text-[0.72rem] font-normal text-[#4b647d]">
            {hint}
          </span>
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor={id}
            className="relative overflow-hidden inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white border-2 border-dashed border-[#0f7f8b] text-[#0f7f8b] hover:bg-[#e6f4f6] text-[0.84rem] font-bold cursor-pointer transition-colors"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>
              {slot === 'faceVerification'
                ? 'Upload Selfie Photo / Camera'
                : 'Upload Photo / Camera'}
            </span>
            <input
              id={id}
              type="file"
              accept={slot === 'faceVerification' ? 'image/*' : 'image/*,.pdf'}
              onChange={(e) => handleDocUpload(e, slot)}
              className="sr-only"
            />
          </label>
          <span
            className={`text-[0.82rem] max-w-[260px] truncate ${
              uploaded
                ? 'font-bold text-[#15803d]'
                : 'text-[#4b647d]'
            }`}
          >
            {uploaded ? uploaded.fileName : emptyText}
          </span>
        </div>

        {uploaded && (
          <div className="pt-1 flex items-center gap-3">
            {uploaded.isPdf ? (
              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-[#cbd5e1] text-xs font-bold text-[#062a4e]">
                <FileText className="w-4 h-4 text-[#0f7f8b]" />
                <span>PDF Document Ready</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setPreviewModalDoc({ title: label.replace(' *', ''), doc: uploaded })
                }
                className="group relative rounded-lg overflow-hidden border border-[#cbd5e1] shadow-xs hover:scale-[1.03] transition-transform cursor-pointer"
                title="Click to inspect full photo"
              >
                <img
                  src={uploaded.dataUrl}
                  alt={label}
                  referrerPolicy="no-referrer"
                  className="max-h-[86px] max-w-[140px] object-cover block"
                />
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="bg-gradient-to-b from-[#f0f9ff] to-[#f8fafc] py-9 pb-16 min-h-[84vh] animate-page-fade">
      <div className="max-w-[1200px] mx-auto px-5">
        {/* Main Register Split Card */}
        <div className="bg-white rounded-[22px] border-[1.5px] border-[#c5d8e6] shadow-[0_22px_50px_rgba(6,42,78,0.12)] overflow-hidden grid grid-cols-1 lg:grid-cols-[320px_1fr] max-w-[1100px] mx-auto">
          {/* Left Checklist Panel */}
          <aside className="hidden lg:flex flex-col justify-between bg-gradient-to-br from-[#062a4e] via-[#0a446d] to-[#0f7f8b] text-white p-9 px-6">
            <div>
              <span className="inline-block bg-white/20 text-white font-extrabold text-[0.75rem] tracking-[0.06em] uppercase px-3 py-1 rounded-full mb-2.5">
                E-KYC VERIFIED
              </span>
              <h1 className="text-[1.8rem] font-black leading-[1.2] mb-3">
                {mode === 'loan' ? 'Loan Application' : 'Insurance Application'}
              </h1>
              <p className="text-[#d6eef2] text-[0.85rem] leading-[1.6] mb-6">
                Complete all 4 stages for immediate sanction.
              </p>

              <div className="space-y-3">
                {checklistSteps.map((item) => {
                  const isActive = !submittedSuccess && step === item.id;
                  const isDone = submittedSuccess || step > item.id;
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center gap-3 p-3.5 rounded-[16px] border transition-colors ${
                        isActive
                          ? 'bg-white/25 border-white/45 shadow-xs'
                          : isDone
                          ? 'bg-white/15 border-white/25'
                          : 'bg-white/10 border-white/10 opacity-85'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center font-extrabold text-[0.9rem] shrink-0 ${
                          isActive || isDone
                            ? 'bg-white text-[#0a636d]'
                            : 'bg-white/20 text-white'
                        }`}
                      >
                        {isDone ? <Check className="w-4 h-4" /> : item.id}
                      </div>
                      <div className="min-w-0">
                        <p className="font-extrabold text-[0.85rem] leading-tight">
                          {item.title}
                        </p>
                        <p className="text-[#d6eef2] text-[0.7rem] leading-snug mt-0.5">
                          {item.subtitle}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-white/20 pt-4 text-[0.76rem] text-[#d6eef2] flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-[#8ce0df] shrink-0" />
              <span>256-Bit Encrypted Portal System</span>
            </div>
          </aside>

          {/* Right Form / Confirmation Panel */}
          <div className="p-6 sm:p-[34px] bg-white">
            {/* Compact Top Utility Row (Mode toggle + Mobile step badge + Cancel) */}
            {!submittedSuccess && (
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-[#dce7f0]">
                <div className="inline-flex p-1 rounded-xl bg-[#f4f7fb] border border-[#dce7f0]">
                  <button
                    type="button"
                    onClick={() => setMode('loan')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      mode === 'loan'
                        ? 'bg-[#062a4e] text-white'
                        : 'text-[#4b647d] hover:text-[#05223e]'
                    }`}
                  >
                    Loan Application
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('insurance')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      mode === 'insurance'
                        ? 'bg-[#062a4e] text-white'
                        : 'text-[#4b647d] hover:text-[#05223e]'
                    }`}
                  >
                    Insurance Cover
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <span className="lg:hidden text-xs font-extrabold text-[#0f7f8b] bg-[#e6f4f6] px-2.5 py-1 rounded-full">
                    Step {step} of 4
                  </span>
                  <button
                    type="button"
                    onClick={onCancel}
                    className="text-xs font-bold text-[#4b647d] hover:text-[#062a4e] cursor-pointer"
                  >
                    Back to Home
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mb-4 p-3.5 rounded-[10px] bg-[#fef2f2] border border-[#fca5a5] text-[0.83rem] font-bold text-[#b91c1c]"
              >
                {error}
              </div>
            )}

            {/* ==================== STEP 1 ==================== */}
            {!submittedSuccess && step === 1 && (
              <div>
                <h2 className="text-[1.4rem] font-black text-[#062a4e] mb-1">
                  Step 1: Contact &amp; Identity
                </h2>
                <p className="text-[#3f556b] text-[0.85rem] mb-5">
                  Please provide legal contact and address details as on your Aadhaar card.
                </p>

                {!user ? (
                  <div className="mb-5 p-3.5 rounded-xl bg-[#f0f9ff] border border-[#bae6fd] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-extrabold text-[#062a4e]">
                        Optional: Quick-fill with Google
                      </p>
                      <p className="text-[0.76rem] text-[#3f556b]">
                        Sign in with Google to auto-fill, or enter your details below to continue.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleSignInInline}
                      disabled={authLoading}
                      className="px-4 py-2 rounded-full bg-[#062a4e] hover:bg-[#05223e] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {authLoading ? 'Signing in...' : 'Sign in with Google'}
                    </button>
                  </div>
                ) : (
                  <p className="mb-4 text-xs font-bold text-[#15803d]">
                    Active Portal Session: {user.email}
                  </p>
                )}

                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="reg-name"
                      className="block text-[0.84rem] font-bold text-[#062a4e] mb-1.5"
                    >
                      Full Legal Name (as in Aadhaar) *
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Rahul Sharma"
                      className="w-full px-4 py-3 text-[0.95rem] border-[1.5px] border-[#cbd5e1] rounded-[10px] text-[#05223e] focus:outline-none focus:border-[#0f7f8b] focus:ring-3 focus:ring-[#0f7f8b]/15"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-email"
                      className="block text-[0.84rem] font-bold text-[#062a4e] mb-1.5"
                    >
                      Email Address (Sign-in Username) *
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (emailInvalidAlert && validateEmailFormat(e.target.value)) {
                          setEmailInvalidAlert(false);
                        }
                      }}
                      onBlur={() => {
                        if (email.trim() && !validateEmailFormat(email)) {
                          setEmailInvalidAlert(true);
                        }
                      }}
                      placeholder="e.g. name@gmail.com"
                      className="w-full px-4 py-3 text-[0.95rem] border-[1.5px] border-[#cbd5e1] rounded-[10px] text-[#05223e] focus:outline-none focus:border-[#0f7f8b] focus:ring-3 focus:ring-[#0f7f8b]/15"
                    />
                    {emailInvalidAlert && (
                      <div className="mt-2 bg-[#fef2f2] border-[1.5px] border-[#fca5a5] text-[#b91c1c] px-3.5 py-2.5 rounded-[10px] text-[0.83rem] font-bold">
                        Please enter a valid Email ID (e.g. name@gmail.com). Invalid format cannot proceed.
                      </div>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reg-phone"
                      className="block text-[0.84rem] font-bold text-[#062a4e] mb-1.5"
                    >
                      Mobile Number (Aadhaar-linked) *
                    </label>
                    <input
                      id="reg-phone"
                      type="tel"
                      required
                      maxLength={15}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="9876543210"
                      className="w-full px-4 py-3 text-[0.95rem] border-[1.5px] border-[#cbd5e1] rounded-[10px] text-[#05223e] tabular-nums focus:outline-none focus:border-[#0f7f8b] focus:ring-3 focus:ring-[#0f7f8b]/15"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-dob"
                      className="block text-[0.84rem] font-bold text-[#062a4e] mb-1.5"
                    >
                      Date of Birth *
                    </label>
                    <input
                      id="reg-dob"
                      type="date"
                      required
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className="w-full px-4 py-3 text-[0.95rem] border-[1.5px] border-[#cbd5e1] rounded-[10px] text-[#05223e] focus:outline-none focus:border-[#0f7f8b] focus:ring-3 focus:ring-[#0f7f8b]/15"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-address"
                      className="block text-[0.84rem] font-bold text-[#062a4e] mb-1.5"
                    >
                      Residential Address &amp; Place *
                    </label>
                    <textarea
                      id="reg-address"
                      required
                      rows={2}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Door No, Street, City, State, PIN"
                      className="w-full px-4 py-3 text-[0.95rem] border-[1.5px] border-[#cbd5e1] rounded-[10px] text-[#05223e] min-h-[72px] focus:outline-none focus:border-[#0f7f8b] focus:ring-3 focus:ring-[#0f7f8b]/15"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => handleNext(2)}
                    className="w-full mt-2 py-3.5 px-6 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white font-bold text-[0.94rem] shadow-[0_6px_16px_rgba(15,127,139,0.26)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>Continue to Step 2</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* ==================== STEP 2 ==================== */}
            {!submittedSuccess && step === 2 && (
              <div>
                <h2 className="text-[1.4rem] font-black text-[#062a4e] mb-1">
                  {mode === 'loan'
                    ? 'Step 2: KYC & Loan Request'
                    : 'Step 2: KYC & Protection Request'}
                </h2>
                <p className="text-[#3f556b] text-[0.85rem] mb-5">
                  Enter your tax IDs and select your desired{' '}
                  {mode === 'loan'
                    ? 'loan amount and tenure.'
                    : 'coverage sum insured.'}
                </p>

                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="reg-aadhaar"
                        className="block text-[0.84rem] font-bold text-[#062a4e] mb-1.5"
                      >
                        Aadhaar Number (12 digits) *
                      </label>
                      <input
                        id="reg-aadhaar"
                        type="text"
                        inputMode="numeric"
                        maxLength={12}
                        value={aadhaarNumber}
                        onChange={(e) =>
                          setAadhaarNumber(e.target.value.replace(/\D/g, ''))
                        }
                        placeholder="12-digit number"
                        className="w-full px-4 py-3 text-[0.95rem] border-[1.5px] border-[#cbd5e1] rounded-[10px] text-[#05223e] tabular-nums focus:outline-none focus:border-[#0f7f8b]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="reg-pan"
                        className="block text-[0.84rem] font-bold text-[#062a4e] mb-1.5"
                      >
                        PAN Card Number *
                      </label>
                      <input
                        id="reg-pan"
                        type="text"
                        maxLength={10}
                        value={panMasked}
                        onChange={(e) =>
                          setPanMasked(e.target.value.toUpperCase())
                        }
                        placeholder="ABCDE1234F"
                        className="w-full px-4 py-3 text-[0.95rem] border-[1.5px] border-[#cbd5e1] rounded-[10px] text-[#05223e] uppercase font-mono-num focus:outline-none focus:border-[#0f7f8b]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="reg-empStatus"
                        className="block text-[0.84rem] font-bold text-[#062a4e] mb-1.5"
                      >
                        Employment Status *
                      </label>
                      <select
                        id="reg-empStatus"
                        value={employmentType}
                        onChange={(e) =>
                          setEmploymentType(e.target.value as EmploymentType)
                        }
                        className="w-full px-4 py-3 text-[0.95rem] border-[1.5px] border-[#cbd5e1] rounded-[10px] bg-white text-[#05223e] focus:outline-none focus:border-[#0f7f8b]"
                      >
                        <option value="Salaried">Salaried (Private / Govt)</option>
                        <option value="Self-Employed">Self Employed / Business</option>
                        <option value="Business Owner">Business Owner</option>
                        <option value="Professional">Doctor / CA / Consultant</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="reg-monthlyIncome"
                        className="block text-[0.84rem] font-bold text-[#062a4e] mb-1.5"
                      >
                        Monthly Take-Home Income (₹) *
                      </label>
                      <input
                        id="reg-monthlyIncome"
                        type="number"
                        min={10000}
                        value={monthlyIncome}
                        onChange={(e) => setMonthlyIncome(e.target.value)}
                        placeholder="e.g. 45000"
                        className="w-full px-4 py-3 text-[0.95rem] border-[1.5px] border-[#cbd5e1] rounded-[10px] text-[#05223e] tabular-nums focus:outline-none focus:border-[#0f7f8b]"
                      />
                    </div>
                  </div>

                  {/* Highlight Loan / Coverage Card */}
                  {mode === 'loan' ? (
                    <div className="bg-[#f0f9ff] p-[18px] rounded-[12px] border border-[#bae6fd] space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-[1.2fr_1fr] gap-4">
                        <div>
                          <label
                            htmlFor="reg-loanAmount"
                            className="block text-[#0a636d] font-extrabold text-[0.9rem] mb-1.5"
                          >
                            Loan Required Amount (₹) *
                          </label>
                          <select
                            id="reg-loanAmount"
                            value={principalAmount}
                            onChange={(e) =>
                              setPrincipalAmount(Number(e.target.value))
                            }
                            className="w-full px-3.5 py-2.5 text-[0.95rem] font-bold text-[#062a4e] bg-white border-[1.5px] border-[#cbd5e1] rounded-[10px] focus:outline-none focus:border-[#0f7f8b]"
                          >
                            {amountSelectOptions.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <p className="text-[0.75rem] text-[#3f556b] mt-1">
                            Select your approved institutional loan limit
                          </p>
                        </div>

                        <div>
                          <label
                            htmlFor="reg-tenure"
                            className="block text-[#0a636d] font-extrabold text-[0.9rem] mb-1.5"
                          >
                            Loan Tenure *
                          </label>
                          <select
                            id="reg-tenure"
                            value={tenureMonths}
                            onChange={(e) =>
                              setTenureMonths(Number(e.target.value))
                            }
                            className="w-full px-3.5 py-2.5 text-[0.95rem] font-bold text-[#062a4e] bg-white border-[1.5px] border-[#cbd5e1] rounded-[10px] focus:outline-none focus:border-[#0f7f8b]"
                          >
                            {tenureSelectOptions.map((m) => (
                              <option key={m} value={m}>
                                {m} Months (1% monthly / {interestRateAnnual}% p.a.)
                              </option>
                            ))}
                          </select>
                          <p className="text-[0.78rem] font-extrabold text-[#0a636d] mt-1 tabular-nums">
                            Est. EMI: {formatINR(monthlyEmi)} / mo
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label
                            htmlFor="reg-loanType"
                            className="block text-[0.76rem] font-bold text-[#062a4e] mb-1"
                          >
                            Loan Category
                          </label>
                          <select
                            id="reg-loanType"
                            value={loanType}
                            onChange={(e) =>
                              setLoanType(e.target.value as LoanType)
                            }
                            className="w-full px-3 py-2 text-xs font-bold text-[#05223e] bg-white border border-[#cbd5e1] rounded-lg focus:outline-none focus:border-[#0f7f8b]"
                          >
                            <option value="Personal Loan">Personal Loan</option>
                            <option value="Business Loan">Business Loan</option>
                            <option value="Working Capital">Working Capital</option>
                            <option value="Medical & Emergency">
                              Medical &amp; Emergency
                            </option>
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor="reg-purpose"
                            className="block text-[0.76rem] font-bold text-[#062a4e] mb-1"
                          >
                            Loan Purpose
                          </label>
                          <input
                            id="reg-purpose"
                            type="text"
                            value={purpose}
                            onChange={(e) => setPurpose(e.target.value)}
                            className="w-full px-3 py-2 text-xs font-semibold text-[#05223e] bg-white border border-[#cbd5e1] rounded-lg focus:outline-none focus:border-[#0f7f8b]"
                          />
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-dashed border-[#bae6fd]">
                        <span className="text-[0.72rem] text-[#0a636d] font-bold block mb-1.5">
                          Quick Select Amount:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_LOAN_AMOUNTS.map((item) => {
                            const active = principalAmount === item.value;
                            return (
                              <button
                                key={item.value}
                                type="button"
                                onClick={() => setPrincipalAmount(item.value)}
                                className={`px-2.5 py-1 rounded-full text-[0.74rem] font-bold transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#0f7f8b] text-white shadow-xs'
                                    : 'bg-white border border-[#0f7f8b] text-[#0f7f8b] hover:bg-[#e6f4f6]'
                                }`}
                              >
                                {item.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-[#f0f9ff] p-[18px] rounded-[12px] border border-[#bae6fd] space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label
                            htmlFor="reg-covCat"
                            className="block text-[#0a636d] font-extrabold text-[0.86rem] mb-1.5"
                          >
                            Protection Category *
                          </label>
                          <select
                            id="reg-covCat"
                            value={coverageCategory}
                            onChange={(e) => {
                              const cat = e.target.value as CoverageCategory;
                              setCoverageCategory(cat);
                              setPlanName(`Bread ${cat} Protection`);
                            }}
                            className="w-full px-3.5 py-2.5 text-sm font-bold text-[#062a4e] bg-white border-[1.5px] border-[#cbd5e1] rounded-[10px]"
                          >
                            <option value="Term Life">Term Life</option>
                            <option value="Health Guard">Health Guard</option>
                            <option value="Loan Shield">Loan Shield</option>
                            <option value="Business Asset">Business Asset</option>
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor="reg-sumInsured"
                            className="block text-[#0a636d] font-extrabold text-[0.86rem] mb-1.5"
                          >
                            Sum Insured (₹) *
                          </label>
                          <select
                            id="reg-sumInsured"
                            value={sumInsured}
                            onChange={(e) =>
                              setSumInsured(Number(e.target.value))
                            }
                            className="w-full px-3.5 py-2.5 text-sm font-bold text-[#062a4e] bg-white border-[1.5px] border-[#cbd5e1] rounded-[10px]"
                          >
                            <option value={500000}>₹5,00,000</option>
                            <option value={1000000}>₹10,00,000</option>
                            <option value={2500000}>₹25,00,000</option>
                            <option value={5000000}>₹50,00,000</option>
                            <option value={10000000}>₹1,00,00,000</option>
                          </select>
                        </div>
                      </div>
                      <p className="text-xs font-extrabold text-[#0a636d] tabular-nums">
                        Estimated Annual Premium: {formatINR(annualPremium)} ·{' '}
                        {planName}
                      </p>
                    </div>
                  )}

                  {/* Bank Account Box */}
                  <div className="bg-[#f8fafc] p-[18px] rounded-[12px] border border-[#cbd5e1] space-y-3.5">
                    <h3 className="text-[0.9rem] font-extrabold text-[#062a4e] flex items-center gap-2">
                      <Landmark className="w-4 h-4 text-[#0f7f8b]" />
                      <span>Disbursement Bank Account Details</span>
                    </h3>

                    <div>
                      <label
                        htmlFor="reg-bankName"
                        className="block text-[0.84rem] font-bold text-[#062a4e] mb-1.5"
                      >
                        Disbursement Bank Name *
                      </label>
                      <input
                        id="reg-bankName"
                        type="text"
                        required
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder="e.g. State Bank of India, HDFC Bank"
                        className="w-full px-4 py-3 text-[0.95rem] bg-white border-[1.5px] border-[#cbd5e1] rounded-[10px] text-[#05223e] focus:outline-none focus:border-[#0f7f8b]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-[1.3fr_1fr] gap-4">
                      <div>
                        <label
                          htmlFor="reg-bankAcc"
                          className="block text-[0.84rem] font-bold text-[#062a4e] mb-1.5"
                        >
                          Bank Account Number *
                        </label>
                        <input
                          id="reg-bankAcc"
                          type="text"
                          required
                          value={bankAcc}
                          onChange={(e) => setBankAcc(e.target.value)}
                          placeholder="Full account number"
                          className="w-full px-4 py-3 text-[0.95rem] bg-white border-[1.5px] border-[#cbd5e1] rounded-[10px] text-[#05223e] tabular-nums focus:outline-none focus:border-[#0f7f8b]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="reg-bankIfsc"
                          className="block text-[0.84rem] font-bold text-[#062a4e] mb-1.5"
                        >
                          Bank IFSC Code *
                        </label>
                        <input
                          id="reg-bankIfsc"
                          type="text"
                          maxLength={11}
                          required
                          value={bankIfsc}
                          onChange={(e) =>
                            setBankIfsc(e.target.value.toUpperCase())
                          }
                          placeholder="SBIN0001234"
                          className="w-full px-4 py-3 text-[0.95rem] bg-white border-[1.5px] border-[#cbd5e1] rounded-[10px] text-[#05223e] uppercase font-mono-num focus:outline-none focus:border-[#0f7f8b]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => handleNext(1)}
                      className="flex-1 py-3 px-4 rounded-full border-[1.5px] border-[#0f7f8b] text-[#0f7f8b] bg-white hover:bg-[#e6f4f6] font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNext(3)}
                      className="flex-[2] py-3 px-5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white font-bold text-sm shadow-[0_6px_16px_rgba(15,127,139,0.26)] inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Continue to Documents Upload</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== STEP 3 ==================== */}
            {!submittedSuccess && step === 3 && (
              <div>
                <h2 className="text-[1.4rem] font-black text-[#062a4e] mb-1">
                  Step 3: Documents Upload
                </h2>
                <p className="text-[#3f556b] text-[0.85rem] mb-5">
                  Upload documents from phone gallery or take a photo directly using mobile camera.
                </p>

                <div className="space-y-4">
                  {/* Client Documents */}
                  <div className="bg-[#f8fafc] border-[1.5px] border-[#e2e8f0] rounded-[14px] p-[18px] space-y-4">
                    <h3 className="text-[0.88rem] font-extrabold text-[#062a4e] uppercase flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#0f7f8b]" />
                      <span>Client Documents</span>
                    </h3>

                    {renderDocUploadRow(
                      'reg-client-aadhaar-front',
                      'Client Aadhaar Front Side Upload *',
                      'Take Photo / Choose File',
                      'clientAadhaarFront'
                    )}
                    {renderDocUploadRow(
                      'reg-client-aadhaar-back',
                      'Client Aadhaar Back Side Upload *',
                      'Take Photo / Choose File',
                      'clientAadhaarBack'
                    )}
                    {renderDocUploadRow(
                      'reg-client-pan-doc',
                      'Client PAN Card or Any Other Documents Upload *',
                      'PAN / Voter ID / Passport',
                      'clientPanDoc'
                    )}
                  </div>

                  {/* Nominee Information & Aadhaar Upload */}
                  <div className="bg-[#f0f9ff] border-[1.5px] border-[#bae6fd] rounded-[14px] p-[18px] space-y-4">
                    <h3 className="text-[0.88rem] font-extrabold text-[#0a636d] uppercase flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#0f7f8b]" />
                      <span>Nominee Information &amp; Aadhaar Upload</span>
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="reg-nominee"
                          className="block text-[0.84rem] font-bold text-[#062a4e] mb-1.5"
                        >
                          Nominee Name *
                        </label>
                        <input
                          id="reg-nominee"
                          type="text"
                          required
                          value={nomineeName}
                          onChange={(e) => setNomineeName(e.target.value)}
                          placeholder="Full name of nominee"
                          className="w-full px-4 py-3 text-[0.95rem] bg-white border-[1.5px] border-[#cbd5e1] rounded-[10px] text-[#05223e] focus:outline-none focus:border-[#0f7f8b]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="reg-nominee-phone"
                          className="block text-[0.84rem] font-bold text-[#062a4e] mb-1.5"
                        >
                          Nominee Contact Number *
                        </label>
                        <input
                          id="reg-nominee-phone"
                          type="tel"
                          maxLength={15}
                          required
                          value={nomineePhone}
                          onChange={(e) => setNomineePhone(e.target.value)}
                          placeholder="10-digit mobile number"
                          className="w-full px-4 py-3 text-[0.95rem] bg-white border-[1.5px] border-[#cbd5e1] rounded-[10px] text-[#05223e] tabular-nums focus:outline-none focus:border-[#0f7f8b]"
                        />
                      </div>
                    </div>

                    {renderDocUploadRow(
                      'reg-nominee-aadhaar-front',
                      'Nominee Aadhaar Front Side Upload *',
                      'Take Photo / Choose File',
                      'nomineeAadhaarFront'
                    )}
                  </div>

                  {/* Client Selfie Photo Upload */}
                  <div className="bg-white border-[1.5px] border-[#93c5fd] rounded-[14px] p-[18px] shadow-[0_4px_14px_rgba(15,127,139,0.08)]">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <h3 className="text-[0.92rem] font-extrabold text-[#062a4e] uppercase flex items-center gap-2">
                        <Camera className="w-4 h-4 text-[#0f7f8b]" />
                        <span>Client Selfie Photo Upload *</span>
                      </h3>
                      <span
                        className={`text-[0.75rem] font-extrabold px-2.5 py-1 rounded-full border ${
                          docs.faceVerification
                            ? 'bg-[#dcfce7] text-[#15803d] border-[#86efac]'
                            : 'bg-[#fef3c7] text-[#b45309] border-[#fde68a]'
                        }`}
                      >
                        {docs.faceVerification ? 'Uploaded' : 'Required'}
                      </span>
                    </div>
                    <p className="text-[0.82rem] text-[#475569] mb-3.5 leading-relaxed">
                      Upload a clear selfie photo of the applicant from your phone gallery or take a photo directly with your camera.
                    </p>
                    {renderDocUploadRow(
                      'reg-client-selfie-photo',
                      'Applicant Selfie Photo *',
                      'Camera / Photo Gallery',
                      'faceVerification',
                      'No selfie uploaded'
                    )}
                  </div>

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => handleNext(2)}
                      className="flex-1 py-3 px-4 rounded-full border-[1.5px] border-[#0f7f8b] text-[#0f7f8b] bg-white hover:bg-[#e6f4f6] font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNext(4)}
                      className="flex-[2] py-3 px-5 rounded-full bg-[#0f7f8b] hover:bg-[#0a636d] text-white font-bold text-sm shadow-[0_6px_16px_rgba(15,127,139,0.26)] inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Continue to Step 4 (Portal Security)</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== STEP 4 ==================== */}
            {!submittedSuccess && step === 4 && (
              <div>
                <h2 className="text-[1.4rem] font-black text-[#062a4e] mb-1">
                  Step 4: Portal Password &amp; Submit
                </h2>
                <p className="text-[#3f556b] text-[0.85rem] mb-5">
                  Create your client account sign-in password and submit your{' '}
                  {mode === 'loan' ? 'loan' : 'insurance'} application.
                </p>

                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="reg-pass"
                        className="block text-[0.84rem] font-bold text-[#062a4e] mb-1.5"
                      >
                        Create Portal Password *
                      </label>
                      <div className="relative flex items-center">
                        <input
                          id="reg-pass"
                          type={showPass ? 'text' : 'password'}
                          required
                          value={portalPassword}
                          onChange={(e) => setPortalPassword(e.target.value)}
                          placeholder="Minimum 6 characters"
                          className="w-full px-4 py-3 pr-20 text-[0.95rem] border-[1.5px] border-[#cbd5e1] rounded-[10px] text-[#05223e] focus:outline-none focus:border-[#0f7f8b]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPass((v) => !v)}
                          className="absolute right-2 px-2.5 py-1 rounded-[7px] bg-[#e6f4f6] border-[1.5px] border-[#8ce0df] text-[#0a636d] hover:bg-[#0f7f8b] hover:text-white hover:border-[#0f7f8b] text-[0.74rem] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          {showPass ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Hide</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>Show</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="reg-pass-confirm"
                        className="block text-[0.84rem] font-bold text-[#062a4e] mb-1.5"
                      >
                        Confirm Portal Password *
                      </label>
                      <div className="relative flex items-center">
                        <input
                          id="reg-pass-confirm"
                          type={showConfirmPass ? 'text' : 'password'}
                          required
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-type password"
                          className="w-full px-4 py-3 pr-20 text-[0.95rem] border-[1.5px] border-[#cbd5e1] rounded-[10px] text-[#05223e] focus:outline-none focus:border-[#0f7f8b]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPass((v) => !v)}
                          className="absolute right-2 px-2.5 py-1 rounded-[7px] bg-[#e6f4f6] border-[1.5px] border-[#8ce0df] text-[#0a636d] hover:bg-[#0f7f8b] hover:text-white hover:border-[#0f7f8b] text-[0.74rem] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          {showConfirmPass ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Hide</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>Show</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Quick Application Review Summary */}
                  <div className="rounded-xl bg-[#f4f7fb] border border-[#dce7f0] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-[#4b647d] block font-semibold">
                        Applicant &amp; PAN
                      </span>
                      <span className="font-bold text-[#062a4e]">
                        {fullName} · {panMasked}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#4b647d] block font-semibold">
                        {mode === 'loan'
                          ? 'Requested Loan & EMI'
                          : 'Protection Sum & Premium'}
                      </span>
                      <span className="font-bold text-[#0f7f8b] tabular-nums">
                        {mode === 'loan'
                          ? `${formatINR(principalAmount)} (${formatINR(monthlyEmi)}/mo × ${tenureMonths}m)`
                          : `${formatINR(sumInsured)} (${formatINR(annualPremium)}/yr)`}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#4b647d] block font-semibold">
                        Disbursement Bank
                      </span>
                      <span className="font-bold text-[#062a4e]">
                        {bankName} ({maskAccountNumber(bankAcc)})
                      </span>
                    </div>
                    <div>
                      <span className="text-[#4b647d] block font-semibold">
                        Nominee &amp; KYC Files
                      </span>
                      <span className="font-bold text-[#15803d]">
                        {nomineeName} · 5 documents attached
                      </span>
                    </div>
                  </div>

                  <p className="text-[0.75rem] text-[#3f556b] flex items-start gap-2">
                    <Lock className="w-3.5 h-3.5 text-[#0f7f8b] shrink-0 mt-0.5" />
                    <span>
                      By submitting this form, you authorize Bread Finance Credit Co. Ltd. to verify your credit score with CIBIL and authenticate uploaded KYC documents.
                    </span>
                  </p>

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => handleNext(3)}
                      className="flex-1 py-3 px-4 rounded-full border-[1.5px] border-[#0f7f8b] text-[#0f7f8b] bg-white hover:bg-[#e6f4f6] font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleSubmitRegistration}
                      className="flex-[2] py-3 px-5 rounded-full bg-gradient-to-r from-[#16a34a] to-[#15803d] hover:opacity-95 disabled:opacity-60 text-white font-bold text-sm shadow-[0_6px_16px_rgba(21,128,61,0.28)] inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>
                        {submitting
                          ? 'Creating Client Account...'
                          : 'Submit & Create Client Account'}
                      </span>
                      <Check className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== SUCCESS CONFIRMATION ==================== */}
            {submittedSuccess && (
              <div className="py-2 pb-6 space-y-5">
                <div className="text-center">
                  <div className="w-[68px] h-[68px] bg-[#dcfce7] text-[#15803d] rounded-full flex items-center justify-center mx-auto mb-3 border-2 border-[#86efac]">
                    <Check className="w-8 h-8" />
                  </div>
                  <span className="inline-block bg-[#dcfce7] text-[#15803d] text-[0.75rem] font-extrabold px-3.5 py-1 rounded-full tracking-wider mb-2">
                    APPLICATION REGISTERED
                  </span>
                  <h2 className="text-[1.6rem] font-black text-[#062a4e] mb-1">
                    Application Submitted Successfully!
                  </h2>
                  <p className="text-[#3f556b] text-[0.85rem]">
                    Complete application details and assigned client credentials below:
                  </p>
                </div>

                {/* Assigned Client Summary Box */}
                <div className="bg-[#f8fafc] border-[1.5px] border-[#bae6fd] rounded-2xl p-5 max-w-[540px] mx-auto shadow-[0_4px_14px_rgba(15,127,139,0.06)]">
                  <div className="bg-[#062a4e] text-white px-4 py-3.5 rounded-xl flex flex-wrap justify-between items-center gap-3 mb-4">
                    <div>
                      <span className="text-[0.7rem] text-[#8ce0df] block font-bold uppercase tracking-wider">
                        Application Client ID
                      </span>
                      <strong className="text-[1.35rem] font-mono-num text-[#8ce0df]">
                        {assignedClientId}
                      </strong>
                    </div>
                    <span className="bg-[#fef3c7] text-[#b45309] text-[0.75rem] font-extrabold px-3 py-1.5 rounded-full border border-[#fde68a]">
                      Pending Loan Approval
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[0.85rem]">
                    <div className="bg-white border border-[#e2e8f0] rounded-[10px] p-3">
                      <span className="text-[0.72rem] text-[#3f556b] block font-bold">
                        Applicant Full Name
                      </span>
                      <strong className="text-[#062a4e]">{fullName}</strong>
                    </div>
                    <div className="bg-white border border-[#e2e8f0] rounded-[10px] p-3">
                      <span className="text-[0.72rem] text-[#3f556b] block font-bold">
                        Registered Email
                      </span>
                      <strong className="text-[#062a4e] break-all">
                        {email}
                      </strong>
                    </div>
                    <div className="bg-white border border-[#e2e8f0] rounded-[10px] p-3">
                      <span className="text-[0.72rem] text-[#3f556b] block font-bold">
                        Mobile Number
                      </span>
                      <strong className="text-[#062a4e] tabular-nums">
                        {phone}
                      </strong>
                    </div>
                    <div className="bg-white border border-[#e2e8f0] rounded-[10px] p-3">
                      <span className="text-[0.72rem] text-[#3f556b] block font-bold">
                        {mode === 'loan'
                          ? 'Applied Loan Amount'
                          : 'Sum Insured'}
                      </span>
                      <strong className="text-[#0a636d] font-black tabular-nums">
                        {formatINR(
                          mode === 'loan' ? principalAmount : sumInsured
                        )}
                      </strong>
                    </div>
                    <div className="bg-white border border-[#e2e8f0] rounded-[10px] p-3">
                      <span className="text-[0.72rem] text-[#3f556b] block font-bold">
                        {mode === 'loan' ? 'Loan Tenure' : 'Protection Plan'}
                      </span>
                      <strong className="text-[#062a4e]">
                        {mode === 'loan' ? `${tenureMonths} Months` : planName}
                      </strong>
                    </div>
                    <div className="bg-white border border-[#e2e8f0] rounded-[10px] p-3">
                      <span className="text-[0.72rem] text-[#3f556b] block font-bold">
                        Nominee Legal Name
                      </span>
                      <strong className="text-[#062a4e]">{nomineeName}</strong>
                    </div>
                  </div>

                  <div className="mt-3.5 bg-[#f0fdf4] border border-[#bbf7d0] rounded-[10px] px-3.5 py-2.5 text-[0.78rem] text-[#15803d] flex items-center gap-2 font-semibold">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>
                      All KYC documents, Nominee Aadhaar &amp; Client Selfie Photo attached to application file.
                    </span>
                  </div>
                </div>

                {/* Step 1: Install App Card */}
                {onOpenInstallApp && (
                  <div className="bg-gradient-to-br from-[#062a4e] to-[#0f7f8b] text-white rounded-[18px] p-5 max-w-[540px] mx-auto shadow-[0_16px_36px_rgba(6,42,78,0.22)] border-[1.5px] border-[#8ce0df]">
                    <div className="flex items-start gap-3.5">
                      <div className="w-12 h-12 rounded-[14px] bg-[#8ce0df]/20 border border-[#8ce0df]/45 flex items-center justify-center shrink-0">
                        <Download className="w-6 h-6 text-[#8ce0df]" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="inline-block bg-[#8ce0df]/20 text-[#8ce0df] text-[0.68rem] font-black px-2.5 py-0.5 rounded-full tracking-wider mb-1.5">
                          STEP 1 • INSTALL BREAD FINANCE APP
                        </span>
                        <h3 className="text-[1.12rem] font-black mb-1">
                          Install App &amp; Open Your Client Account
                        </h3>
                        <p className="text-[0.83rem] text-[#d6eef2] leading-relaxed">
                          Install Bread Finance on your phone or computer for direct tracking of your loan approval, repayments, and client portal.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenInstallApp}
                      className="mt-4 w-full bg-white text-[#062a4e] hover:bg-[#e6f4f6] font-black py-3 px-4 rounded-xl text-[0.9rem] shadow-md inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      <span>Install Bread Finance App Now</span>
                    </button>
                  </div>
                )}

                {/* Step 2: Open Client Account Card */}
                <div className="bg-[#f0fdfa] border-2 border-[#0f7f8b] rounded-[18px] p-5 max-w-[540px] mx-auto shadow-[0_8px_24px_rgba(15,127,139,0.1)]">
                  <span className="inline-block bg-[#062a4e] text-[#8ce0df] text-[0.68rem] font-black px-2.5 py-0.5 rounded-full tracking-wider mb-2">
                    STEP 2 • CLIENT PORTAL ACCESS
                  </span>
                  <h3 className="text-[1.06rem] font-black text-[#062a4e] mb-2">
                    Manage Your Loan &amp; Repayment Schedule:
                  </h3>
                  <ul className="list-disc pl-5 text-[#1e293b] text-[0.83rem] space-y-1 mb-4">
                    <li>
                      View your active sanction status, EMI calendar, and instant receipts inside your Client Account.
                    </li>
                    <li>
                      Review your KYC profile, insurance nominee details, and repayments ledger anytime.
                    </li>
                  </ul>
                  <button
                    type="button"
                    onClick={() => onCompleted(submittedLocalSession)}
                    className="w-full py-3.5 px-5 rounded-xl bg-[#0f7f8b] hover:bg-[#0a636d] text-white font-black text-[0.95rem] shadow-[0_8px_20px_rgba(15,127,139,0.28)] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <span>Open My Client Account</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 3-Step Digital Process Cards Below Application */}
        <div className="mt-12 max-w-[1100px] mx-auto">
          <div className="text-center mb-7">
            <span className="text-[#0f7f8b] font-extrabold text-[0.75rem] tracking-[0.06em] uppercase inline-block mb-2">
              3-STEP DIGITAL PROCESS
            </span>
            <h2 className="text-2xl sm:text-[2rem] font-black text-[#062a4e] mb-1.5">
              Your 30-Minute Path to Loan Disbursement
            </h2>
            <p className="text-[#3f556b] text-[0.92rem] max-w-[620px] mx-auto">
              100% paperless institutional process with automated underwriting and same-day wallet credit.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white rounded-[22px] border border-[#bae6fd] overflow-hidden shadow-[0_2px_12px_rgba(6,42,78,0.05)] hover:shadow-[0_10px_30px_rgba(6,42,78,0.08)] transition-shadow">
              <div className="h-[195px] relative overflow-hidden bg-[#062a4e]">
                <img
                  src="/src/assets/images/personal_loan_lifestyle_1796755949732.jpg"
                  alt="Instant Digital e-KYC"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
                <span className="absolute top-3 left-3 bg-[#062a4e]/90 text-white text-[0.72rem] font-extrabold px-2.5 py-1 rounded-md">
                  STAGE 01
                </span>
              </div>
              <div className="p-5">
                <h3 className="text-[1.12rem] font-black text-[#062a4e] mb-1.5">
                  Instant Digital e-KYC
                </h3>
                <p className="text-[#2d4358] text-[0.86rem] leading-relaxed mb-3">
                  Fill your basic Aadhaar, PAN, and address details. Upload documents seamlessly from your smartphone camera or photo gallery.
                </p>
                <div className="text-[0.76rem] font-bold text-[#0f7f8b] inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  <span>3-minute form completion · Zero branch visit</span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-[22px] border border-[#bae6fd] overflow-hidden shadow-[0_2px_12px_rgba(6,42,78,0.05)] hover:shadow-[0_10px_30px_rgba(6,42,78,0.08)] transition-shadow">
              <div className="h-[195px] relative overflow-hidden bg-[#062a4e]">
                <img
                  src="/src/assets/images/business_loan_growth_1796755951572.jpg"
                  alt="Transparent Credit Sanction"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
                <span className="absolute top-3 left-3 bg-[#062a4e]/90 text-white text-[0.72rem] font-extrabold px-2.5 py-1 rounded-md">
                  STAGE 02
                </span>
              </div>
              <div className="p-5">
                <h3 className="text-[1.12rem] font-black text-[#062a4e] mb-1.5">
                  Transparent Credit Sanction
                </h3>
                <p className="text-[#2d4358] text-[0.86rem] leading-relaxed mb-3">
                  Underwriting review validates your eligible limit up to ₹40 Lakhs at a steady 1% monthly / 11.9% p.a. reducing balance rate without hidden fees.
                </p>
                <div className="text-[0.76rem] font-bold text-[#15803d] inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>100% upfront clear APR · No balloon penalties</span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-[22px] border border-[#bae6fd] overflow-hidden shadow-[0_2px_12px_rgba(6,42,78,0.05)] hover:shadow-[0_10px_30px_rgba(6,42,78,0.08)] transition-shadow">
              <div className="h-[195px] relative overflow-hidden bg-[#062a4e]">
                <img
                  src="/src/assets/images/insurance_protection_1796755949853.jpg"
                  alt="Wallet Credit & Withdrawal"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
                <span className="absolute top-3 left-3 bg-[#062a4e]/90 text-white text-[0.72rem] font-extrabold px-2.5 py-1 rounded-md">
                  STAGE 03
                </span>
              </div>
              <div className="p-5">
                <h3 className="text-[1.12rem] font-black text-[#062a4e] mb-1.5">
                  Wallet Credit &amp; Withdrawal
                </h3>
                <p className="text-[#2d4358] text-[0.86rem] leading-relaxed mb-3">
                  Approved funds reflect immediately in your Client Clearing account and transfer directly to your verified disbursement bank account.
                </p>
                <div className="text-[0.76rem] font-bold text-[#0f7f8b] inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  <span>Same-day bank clearing · 24/7 portal tracking</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Document Full-Size Preview Modal */}
      {previewModalDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewModalDoc.title}
          onClick={() => setPreviewModalDoc(null)}
          className="fixed inset-0 z-50 bg-[#062a4e]/75 backdrop-blur-xs flex items-center justify-center p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[22px] border-[1.5px] border-[#c5d8e6] max-w-[680px] w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-4 border-b border-[#e2e8f0] pb-3">
              <strong className="text-[#062a4e] text-base">
                {previewModalDoc.title}
              </strong>
              <button
                type="button"
                onClick={() => setPreviewModalDoc(null)}
                className="px-3 py-1 rounded-full border border-[#0f7f8b] text-[#0f7f8b] text-xs font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-[#e6f4f6]"
              >
                <X className="w-3.5 h-3.5" />
                <span>Close</span>
              </button>
            </div>
            <div className="flex items-center justify-center min-h-[200px]">
              <img
                src={previewModalDoc.doc.dataUrl}
                alt={previewModalDoc.title}
                referrerPolicy="no-referrer"
                className="max-h-[70vh] max-w-full rounded-lg shadow-md"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
