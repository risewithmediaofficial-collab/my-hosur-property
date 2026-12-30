import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import useAuth from "../hooks/useAuth";
import useBodyScrollLock from "../hooks/useBodyScrollLock";
import { submitVisitorLead } from "../services/api/visitorApi";
import BrandLogo from "./BrandLogo";
import {
  BriefcaseIcon,
  BuildingOffice2Icon,
  CheckCircleIcon,
  HandshakeIcon,
  HomeModernIcon,
  MapPinIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UserGroupIcon,
  XMarkIcon,
} from "./AppIcons";

const CONSENT_KEY = "mhp_consent_accepted_v1";
const VISITOR_DETAILS_KEY = "mhp_visitor_details_submitted_v1";
const VISITOR_DISMISSED_SESSION_KEY = "mhp_visitor_dismissed_session_v1";

const ANIMATED_TAGLINES = [
  "Discover DTCP & HNTDA Approved Plots in Hosur",
  "Verified Homes, Villas & Commercial Spaces",
  "100% Legal Title Check & Transparent Registration",
  "Zero-Hassle Buying, Selling & Rental Guidance",
];

const VISITOR_ROLES = [
  { value: "Sellers", label: "Sellers", icon: HandshakeIcon },
  { value: "Buyers", label: "Buyers", icon: HomeModernIcon },
  { value: "Rent & Lease", label: "Rent & Lease", icon: BuildingOffice2Icon },
  { value: "Tenants", label: "Tenants", icon: UserGroupIcon },
  { value: "JV/JD", label: "JV/JD", icon: BriefcaseIcon },
  { value: "Agent", label: "Agent", icon: SparklesIcon },
];

const readFlag = (key) => {
  try {
    return localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
};

const writeFlag = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in restricted environments
  }
};

const readSessionFlag = (key) => {
  try {
    return sessionStorage.getItem(key) === "true";
  } catch {
    return false;
  }
};

const writeSessionFlag = (key, value) => {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in restricted environments
  }
};

const VisitorOnboardingFlow = () => {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  const [consentAccepted, setConsentAccepted] = useState(() => readFlag(CONSENT_KEY));
  const [detailsSubmitted, setDetailsSubmitted] = useState(() => readFlag(VISITOR_DETAILS_KEY));
  const [dismissedForSession, setDismissedForSession] = useState(() =>
    readSessionFlag(VISITOR_DISMISSED_SESSION_KEY)
  );

  const [termsChecked, setTermsChecked] = useState(true);
  const [cookiesChecked, setCookiesChecked] = useState(true);
  const [cacheChecked, setCacheChecked] = useState(true);
  const [consentError, setConsentError] = useState("");

  const [taglineIndex, setTaglineIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    place: "",
    roleInterest: "",
  });

  const isExcludedRoute =
    location.pathname.startsWith("/admin") ||
    location.pathname.startsWith("/auth");

  const showConsentModal = !isExcludedRoute && !consentAccepted;
  const showDetailsModal =
    !isExcludedRoute &&
    consentAccepted &&
    !detailsSubmitted &&
    !dismissedForSession &&
    !loading &&
    !isAuthenticated;

  const handleCloseDetailsModal = () => {
    writeSessionFlag(VISITOR_DISMISSED_SESSION_KEY, "true");
    setDismissedForSession(true);
  };

  useBodyScrollLock(showConsentModal || showDetailsModal);

  useEffect(() => {
    if (!showDetailsModal) return undefined;
    const interval = window.setInterval(() => {
      setTaglineIndex((prev) => (prev + 1) % ANIMATED_TAGLINES.length);
    }, 3200);
    return () => window.clearInterval(interval);
  }, [showDetailsModal]);

  const handleAcceptConsent = () => {
    if (!termsChecked || !cookiesChecked || !cacheChecked) {
      setConsentError("CONSENT_REQUIRED: Please accept Terms & Conditions, Cookies, and Cache to continue.");
      return;
    }
    setConsentError("");
    writeFlag(CONSENT_KEY, "true");
    setConsentAccepted(true);
  };

  const handleSubmitDetails = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!form.name.trim()) {
      setFormError("NAME_REQUIRED: Please enter your full name.");
      return;
    }
    const digits = form.phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) {
      setFormError("INVALID_PHONE: Please enter a valid 10-digit mobile number.");
      return;
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setFormError("INVALID_EMAIL: Please enter a valid email address or leave it blank.");
      return;
    }
    if (!form.place.trim()) {
      setFormError("PLACE_REQUIRED: Please enter your place (e.g. Hosur).");
      return;
    }
    if (!form.roleInterest) {
      setFormError("INVALID_ROLE_SELECTION: Please select what you are looking for.");
      return;
    }

    setSubmitting(true);
    try {
      await submitVisitorLead({
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        place: form.place.trim(),
        roleInterest: form.roleInterest,
        termsAccepted: true,
        cookiesAccepted: true,
        cacheAccepted: true,
        sourcePage: location.pathname,
      });
      writeFlag(VISITOR_DETAILS_KEY, "true");
      setDetailsSubmitted(true);
      toast.success("Welcome to MyHosurProperty!");
    } catch (error) {
      const code = error.response?.data?.code || "SUBMISSION_ERROR";
      const message =
        error.response?.data?.message ||
        "Unable to save your details right now. Please try again.";
      setFormError(`${code}: ${message}`);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  if (showConsentModal) {
    return (
      <div
        className="fixed inset-0 z-[105] flex items-end sm:items-center justify-center bg-navy/70 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="consent-modal-title"
      >
        <div className="w-full max-w-lg rounded-2xl sm:rounded-3xl bg-white p-5 sm:p-7 shadow-2xl border border-slate-200 my-auto">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-orange/10 text-orange">
              <ShieldCheckIcon className="h-6 w-6" />
            </div>
            <div>
              <h2
                id="consent-modal-title"
                className="text-lg sm:text-xl font-bold text-navy font-philosopher"
              >
                Terms, Cookies &amp; Cache Preferences
              </h2>
              <p className="text-xs text-slate-500">
                Please review and accept to browse MyHosurProperty smoothly.
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2.5 text-xs sm:text-sm text-slate-700">
            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={termsChecked}
                onChange={(e) => setTermsChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-orange rounded"
              />
              <span>
                <strong className="text-navy">Terms &amp; Conditions:</strong> I agree to the MyHosurProperty platform terms, verified listing guidelines, and privacy policy.
              </span>
            </label>

            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={cookiesChecked}
                onChange={(e) => setCookiesChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-orange rounded"
              />
              <span>
                <strong className="text-navy">Essential &amp; Preference Cookies:</strong> Used to remember your language, saved properties, and login session.
              </span>
            </label>

            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={cacheChecked}
                onChange={(e) => setCacheChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-orange rounded"
              />
              <span>
                <strong className="text-navy">Local Cache Optimization:</strong> Enables instant page loads and smoother browsing across Hosur listings.
              </span>
            </label>
          </div>

          {consentError && (
            <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {consentError}
            </p>
          )}

          <button
            type="button"
            onClick={handleAcceptConsent}
            className="site-button-primary mt-5 w-full inline-flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white shadow-md shadow-orange/20"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>Accept All &amp; Continue</span>
          </button>
        </div>
      </div>
    );
  }

  if (showDetailsModal) {
    return (
      <div
        className="fixed inset-0 z-[104] flex items-start sm:items-center justify-center bg-navy/70 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="visitor-onboarding-title"
      >
        <div className="relative w-full max-w-lg md:max-w-2xl max-h-[92dvh] overflow-y-auto rounded-2xl sm:rounded-3xl bg-white p-4 sm:p-6 md:p-7 shadow-2xl border border-slate-200 my-auto">
          <button
            type="button"
            onClick={handleCloseDetailsModal}
            aria-label="Close form and browse website"
            className="absolute right-3.5 top-3.5 inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-500 transition hover:bg-slate-100 hover:text-navy"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>

          <div className="flex flex-col items-center text-center">
            <BrandLogo className="h-10 sm:h-12 w-auto" />
            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-orange/10 px-3.5 py-1 text-[11px] sm:text-xs font-bold text-orange animate-pulse">
              <SparklesIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{ANIMATED_TAGLINES[taglineIndex]}</span>
            </div>
            <h2
              id="visitor-onboarding-title"
              className="mt-2 text-lg sm:text-2xl font-bold text-navy font-philosopher"
            >
              Welcome! Please tell us about you
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
              Fill in your details to enter the website.
            </p>
          </div>

          <form onSubmit={handleSubmitDetails} className="mt-4 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  className="site-input w-full"
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Your full name"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Phone number <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden focus-within:border-orange focus-within:ring-2 focus-within:ring-orange/20 transition-all h-[42px]">
                  <span className="shrink-0 whitespace-nowrap flex h-full items-center px-3 text-xs font-bold text-slate-600 bg-slate-100 border-r border-slate-200 select-none">
                    +91
                  </span>
                  <input
                    type="tel"
                    required
                    className="w-full min-w-0 bg-transparent px-3 py-2 text-sm font-medium text-navy placeholder:text-slate-400 focus:outline-none"
                    value={form.phone}
                    onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                    placeholder="98765 43210"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Email ID <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="email"
                  className="site-input w-full"
                  value={form.email}
                  onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                  placeholder="you@example.com (optional)"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Your place <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden focus-within:border-orange focus-within:ring-2 focus-within:ring-orange/20 transition-all h-[42px]">
                  <MapPinIcon className="h-4 w-4 text-slate-400 shrink-0 ml-3" />
                  <input
                    type="text"
                    required
                    className="w-full min-w-0 bg-transparent px-2.5 py-2 text-sm font-medium text-navy placeholder:text-slate-400 focus:outline-none"
                    value={form.place}
                    onChange={(e) => setForm((prev) => ({ ...prev, place: e.target.value }))}
                    placeholder="e.g. Hosur"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                I am a <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {VISITOR_ROLES.map((item) => {
                  const Icon = item.icon;
                  const active = form.roleInterest === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, roleInterest: item.value }))}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-all text-left ${
                        active
                          ? "border-orange bg-orange/10 text-navy ring-2 ring-orange/30"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <Icon className={`h-4 w-4 shrink-0 ${active ? "text-orange" : "text-slate-400"}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {formError && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="site-button-primary w-full inline-flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white shadow-md shadow-orange/20 disabled:opacity-60"
            >
              <span>{submitting ? "Entering Website..." : "Enter Website"}</span>
            </button>

            <div className="flex items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-slate-400">
                Your details are shared only with MyHosurProperty.
              </p>
              <button
                type="button"
                onClick={handleCloseDetailsModal}
                className="text-xs font-semibold text-slate-500 hover:text-navy underline shrink-0"
              >
                Skip &amp; browse site
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return null;
};

export default VisitorOnboardingFlow;
