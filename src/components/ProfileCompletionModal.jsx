import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import useAuth from "../hooks/useAuth";
import useBodyScrollLock from "../hooks/useBodyScrollLock";
import { updateProfile } from "../services/api/authApi";
import BrandLogo from "./BrandLogo";
import {
  BuildingOffice2Icon,
  CheckCircleIcon,
  HandshakeIcon,
  HomeModernIcon,
  MapPinIcon,
  UserGroupIcon,
  UserIcon,
} from "./AppIcons";

const ROLE_OPTIONS = [
  { value: "seller", label: "Seller / Owner", icon: HandshakeIcon },
  { value: "buyer", label: "Buyer / Tenant", icon: HomeModernIcon },
  { value: "agent", label: "Agent / Media", icon: UserGroupIcon },
  { value: "broker", label: "Developer", icon: BuildingOffice2Icon },
  { value: "builder", label: "Builder", icon: UserIcon },
];

const ProfileCompletionModal = () => {
  const { token, user, loading, isAuthenticated, refreshProfile } = useAuth();
  const location = useLocation();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    role: "",
  });

  const isAuthPage =
    location.pathname.startsWith("/auth") ||
    location.pathname.startsWith("/admin/login");

  const isAlreadyFilled = Boolean(
    user?.profileCompleted ||
      (user?.email && user?.address && user?.phone && user?.role && user?.role !== "buyer")
  );

  const shouldShow = Boolean(
    isAuthenticated &&
      !loading &&
      user &&
      user.role !== "admin" &&
      !isAuthPage &&
      !isAlreadyFilled
  );

  useBodyScrollLock(shouldShow);

  useEffect(() => {
    if (!user) return;
    const rawPhone = String(user.phone || "").replace(/^91(?=\d{10}$)/, "");
    setForm({
      name: user.name || "",
      phone: rawPhone,
      email: user.email || "",
      address: user.address || "",
      role: user.role && user.role !== "buyer" ? user.role : "",
    });
  }, [user]);

  if (!shouldShow) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Please enter your full name.");
      return;
    }
    if (!form.phone.trim() || form.phone.replace(/\D/g, "").length < 10) {
      toast.error("Please enter a valid 10-digit mobile number.");
      return;
    }
    if (!form.email.trim()) {
      toast.error("Please enter your email address.");
      return;
    }
    if (!form.address.trim()) {
      toast.error("Please enter your place or address.");
      return;
    }
    if (!form.role) {
      toast.error("Please select who you are (Seller, Buyer, Agent, Developer, or Builder).");
      return;
    }

    setSaving(true);
    try {
      const result = await updateProfile(token, {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
        role: form.role,
      });
      if (result?.success) {
        toast.success("Profile details saved!");
        if (refreshProfile) {
          await refreshProfile();
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save details. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start sm:items-center justify-center bg-navy/70 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-completion-title"
    >
      <div className="relative w-full max-w-lg md:max-w-2xl max-h-[92dvh] overflow-y-auto rounded-2xl sm:rounded-3xl bg-white p-4 sm:p-6 md:p-7 shadow-2xl border border-slate-200 my-auto">
        <div className="flex flex-col items-center text-center">
          <BrandLogo className="h-10 sm:h-12 w-auto" />
          <h2
            id="profile-completion-title"
            className="mt-2.5 text-lg sm:text-2xl font-bold text-navy font-philosopher"
          >
            Welcome! Please tell us about you
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            Complete your profile details once to continue using MyHosurProperty.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 sm:mt-5 space-y-4">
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
                Email ID <span className="text-red-500">*</span>
              </label>
              <input
                type="email"
                required
                className="site-input w-full"
                value={form.email}
                onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Your place / Address <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden focus-within:border-orange focus-within:ring-2 focus-within:ring-orange/20 transition-all h-[42px]">
                <MapPinIcon className="h-4 w-4 text-slate-400 shrink-0 ml-3" />
                <input
                  type="text"
                  required
                  className="w-full min-w-0 bg-transparent px-2.5 py-2 text-sm font-medium text-navy placeholder:text-slate-400 focus:outline-none"
                  value={form.address}
                  onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                  placeholder="e.g. Bagalur Road, Hosur"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              I am a <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-3 gap-2">
              {ROLE_OPTIONS.map((option) => {
                const Icon = option.icon;
                const active = form.role === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, role: option.value }))}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-all text-left ${
                      active
                        ? "border-orange bg-orange/10 text-navy ring-2 ring-orange/30"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? "text-orange" : "text-slate-400"}`} />
                    <span className="truncate">{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="site-button-primary w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white shadow-md shadow-orange/20 disabled:opacity-60"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>{saving ? "Saving Details..." : "Save & Continue"}</span>
          </button>

          <p className="text-center text-[11px] text-slate-400 pt-1">
            Your details are shared only with MyHosurProperty to personalize your experience.
          </p>
        </form>
      </div>
    </div>
  );
};

export default ProfileCompletionModal;
