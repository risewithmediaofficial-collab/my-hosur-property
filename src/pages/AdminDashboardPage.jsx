import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Loader from "../components/Loader";
import useAuth from "../hooks/useAuth";
import {
  fetchAdminCustomerRequests,
  fetchAdminLeadPrice,
  fetchAdminLeads,
  fetchAdminLeadUnlocks,
  fetchAdminMetrics,
  fetchAdminPayments,
  fetchAdminPropertyApplications,
  fetchAdminUsers,
  updateAdminLeadPrice,
  toggleUserStatus,
  updateAdminUserNotes,
  sendAdminEmail,
  deleteAdminUser,
  deleteAdminLead,
  deleteAdminCustomerRequest,
  deleteAdminLeadUnlock,
  fetchAdminPaymentRequests,
  approveAdminPaymentRequest,
  rejectAdminPaymentRequest,
  updateUserRole,
  fetchAdminRoleChangeRequests,
  approveAdminRoleChangeRequest,
  rejectAdminRoleChangeRequest,
  fetchAdminRecycleBin,
  restoreRecycleBinItem,
  permanentDeleteRecycleBinItem,
  emptyAdminRecycleBin,
  fetchAdminActivityLogs,
} from "../services/api/adminApi";
import toast from "react-hot-toast";
import PropertyPostingForm from "../components/PropertyPostingForm";
import DashboardSidebar from "../components/DashboardSidebar";
import useBodyScrollLock from "../hooks/useBodyScrollLock";
import { deleteProperty, fetchProperties } from "../services/api/propertyApi";
import { updateLeadApproval } from "../services/api/leadApi";
import { deleteAdminVisitorLead, fetchAdminVisitorLeads } from "../services/api/visitorApi";
import { PROPERTY_PLACEHOLDER_IMAGE } from "../constants/propertyMedia";
import { getPropertyImageAlt, getPropertyPath } from "../utils/seo";
import {
  AdjustmentsHorizontalIcon,
  ArrowDownTrayIcon,
  UsersIcon,
  ChartBarIcon,
  HomeModernIcon,
  BanknotesIcon,
  ChatBubbleLeftRightIcon,
  Cog6ToothIcon,
  EnvelopeIcon,
  TicketIcon,
  XMarkIcon,
  TrashIcon,
  ArrowPathIcon,
  ActivityIcon,
  RefreshIcon,
  CheckCircleIcon,
} from "../components/AppIcons";

const formatCustomerRequestLabel = (item) => {
  if (!item) return "Request";
  if (item.serviceType) return item.serviceType;
  if (item.requestCategory === "loan") return "Loan Request";
  if (item.requestCategory === "interior") return "Interior Service Request";
  if (item.requestCategory === "construction") return "Construction Service Request";
  if (item.requestCategory === "property_management") return "Property Management Request";
  if (item.requestCategory === "home_office_services") return "Home & Office Service Request";
  if (item.requestCategory === "property_rent") return `${item.propertyType || "Property"} Rent`;
  if (item.requestCategory === "property_sell") return `${item.propertyType || "Property"} Sell`;
  if (item.requestCategory === "property_buy") return `${item.propertyType || "Property"} Buy`;
  return item.propertyType || "Property Requirement";
};

const formatAdminDate = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  return isNaN(date.getTime()) ? "-" : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const formatAdminTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return isNaN(date.getTime()) ? "" : date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
};

const formatAdminDateTime = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  if (isNaN(date.getTime())) return "-";
  return `${date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}, ${date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })}`;
};

const formatTimeAgo = (dateStr) => {
  if (!dateStr) return "-";
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return "-";
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
};

const AdminDashboardPage = () => {
  const { token } = useAuth();
  const [metrics, setMetrics] = useState({});
  const [users, setUsers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [propertyListings, setPropertyListings] = useState([]);
  const [leads, setLeads] = useState([]);
  const [customerRequests, setCustomerRequests] = useState([]);
  const [leadUnlocks, setLeadUnlocks] = useState([]);
  const [leadPrice, setLeadPrice] = useState(200);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState(null);
  const [userProperties, setUserProperties] = useState([]);
  const [userSearch, setUserSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  // Recycle Bin states
  const [recycleBinData, setRecycleBinData] = useState({
    items: [],
    counts: { total: 0, users: 0, properties: 0, leads: 0, requests: 0 },
  });
  const [recycleBinFilter, setRecycleBinFilter] = useState("all");
  const [recycleBinSearch, setRecycleBinSearch] = useState("");
  const [recycleBinLoading, setRecycleBinLoading] = useState(false);
  const [recycleActionLoading, setRecycleActionLoading] = useState(false);

  // Live Activity Tracker states
  const [activityLogs, setActivityLogs] = useState([]);
  const [activityLogsLoading, setActivityLogsLoading] = useState(false);
  const [activityActionFilter, setActivityActionFilter] = useState("all");
  const [activityEntityFilter, setActivityEntityFilter] = useState("all");
  const [activitySearch, setActivitySearch] = useState("");
  const [activityAutoRefresh, setActivityAutoRefresh] = useState(true);
  const [filterRole, setFilterRole] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [paymentPlanFilter, setPaymentPlanFilter] = useState("all");
  const [paymentPlanOptions, setPaymentPlanOptions] = useState([]);
  const [paymentRequests, setPaymentRequests] = useState([]);
  const [roleChangeRequests, setRoleChangeRequests] = useState([]);
  const [moderatingPaymentRequest, setModeratingPaymentRequest] = useState(null);
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [approvedPlan, setApprovedPlan] = useState("Starter");
  const [durationDays, setDurationDays] = useState("30");
  const [customExpiryDate, setCustomExpiryDate] = useState("");
  const [adminNotes, setAdminNotes] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const queryTab = searchParams.get("tab") || "overview";
  const [activeTab, setActiveTab] = useState(queryTab);

  useEffect(() => {
    const qTab = searchParams.get("tab") || "overview";
    setActiveTab((prev) => (prev !== qTab ? qTab : prev));
  }, [searchParams]);

  const handleTabChange = (newTab) => {
    setActiveTab(newTab);
    setSearchParams(newTab === "overview" ? {} : { tab: newTab }, { replace: true });
  };
  const [leadView, setLeadView] = useState("inquiries");
  const [selectedLeadItem, setSelectedLeadItem] = useState(null);
  const [editingNotes, setEditingNotes] = useState(false);
  const [tempNotes, setTempNotes] = useState("");

  // Search & Filter States across all admin tabs
  const [propertySearch, setPropertySearch] = useState("");
  const [propertyTypeFilter, setPropertyTypeFilter] = useState("all");
  const [propertyStatusFilter, setPropertyStatusFilter] = useState("all");
  const [propertyIntentFilter, setPropertyIntentFilter] = useState("all");
  const [propertyApprovalFilter, setPropertyApprovalFilter] = useState("all");
  const [propertyFacingFilter, setPropertyFacingFilter] = useState("all");
  const [propertySortOrder, setPropertySortOrder] = useState("newest");

  const [leadSearch, setLeadSearch] = useState("");
  const [leadStatusFilter, setLeadStatusFilter] = useState("all");

  const [paymentRequestSearch, setPaymentRequestSearch] = useState("");
  const [paymentRequestStatusFilter, setPaymentRequestStatusFilter] = useState("all");

  const [paymentSearch, setPaymentSearch] = useState("");
  const [visitorLeads, setVisitorLeads] = useState([]);
  const [visitorLeadSearch, setVisitorLeadSearch] = useState("");
  const [visitorLeadRoleFilter, setVisitorLeadRoleFilter] = useState("all");

  // Email state
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [emailTarget, setEmailTarget] = useState(null); // 'all', or user._id
  const [sendingEmail, setSendingEmail] = useState(false);

  const navigate = useNavigate();
  useBodyScrollLock(Boolean(selectedUser) || emailModalOpen || Boolean(selectedLeadItem));

  const overviewStats = useMemo(() => [
    { key: "users", label: "Users", value: metrics.users || users.length || 0, icon: <UsersIcon className="h-5 w-5" /> },
    { key: "properties", label: "Properties", value: metrics.properties || propertyListings.length || 0, icon: <HomeModernIcon className="h-5 w-5" /> },
    { key: "payments", label: "Payments", value: metrics.payments || payments.length || 0, icon: <BanknotesIcon className="h-5 w-5" /> },
    { key: "leads", label: "Lead Requests", value: metrics.leads || leads.length || 0, icon: <TicketIcon className="h-5 w-5" /> },
  ], [metrics, users.length, propertyListings.length, payments.length, leads.length]);

  const exportToExcel = () => {
    const headers = ["Name", "Email", "Phone", "Address", "Role", "Status", "Plan", "Credits", "Prop Added", "Matches Sent", "Leads Bought", "Admin Notes", "Date Joined"];
    const rows = users.map(u => [
      u.name,
      u.email,
      u.phone || "-",
      u.address || "-",
      u.role,
      u.status || "active",
      u.activePlanName || "Free",
      u.activePlan?.leadCredits ?? u.leadCredits ?? 0,
      u.propertyStats?.total || 0,
      u.customerLeadStats?.got || 0,
      u.customerLeadStats?.bought || 0,
      u.adminNotes || "-",
      new Date(u.createdAt).toLocaleDateString("en-IN")
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.map(cell => `"${cell}"`).join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `registered_users_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const loadRecycleBin = useCallback(async () => {
    if (!token) return;
    try {
      setRecycleBinLoading(true);
      const res = await fetchAdminRecycleBin(token, {
        type: recycleBinFilter,
        search: recycleBinSearch,
      });
      setRecycleBinData(res || { items: [], counts: { total: 0, users: 0, properties: 0, leads: 0, requests: 0 } });
    } catch (err) {
      console.error("[loadRecycleBin] Error:", err);
    } finally {
      setRecycleBinLoading(false);
    }
  }, [token, recycleBinFilter, recycleBinSearch]);

  const loadActivityLogs = useCallback(async () => {
    if (!token) return;
    try {
      setActivityLogsLoading(true);
      const res = await fetchAdminActivityLogs(token, {
        action: activityActionFilter,
        entityType: activityEntityFilter,
        search: activitySearch,
        limit: 100,
      });
      setActivityLogs(res?.items || []);
    } catch (err) {
      console.error("[loadActivityLogs] Error:", err);
    } finally {
      setActivityLogsLoading(false);
    }
  }, [token, activityActionFilter, activityEntityFilter, activitySearch]);

  const handleRestoreItem = async (type, id, title) => {
    try {
      setRecycleActionLoading(true);
      const res = await restoreRecycleBinItem(token, type, id);
      toast.success(res.message || `"${title}" restored successfully!`);
      await loadRecycleBin();
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to restore ${type}`);
    } finally {
      setRecycleActionLoading(false);
    }
  };

  const handlePermanentDeleteItem = async (type, id, title) => {
    if (!window.confirm(`PERMANENTLY PURGE "${title}" from the database? This action CANNOT be undone.`)) return;
    try {
      setRecycleActionLoading(true);
      const res = await permanentDeleteRecycleBinItem(token, type, id);
      toast.success(res.message || `"${title}" permanently deleted.`);
      await loadRecycleBin();
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to permanently delete ${type}`);
    } finally {
      setRecycleActionLoading(false);
    }
  };

  const handleEmptyRecycleBin = async (type = "all") => {
    const targetLabel = type === "all" ? "ALL items in the Recycle Bin" : `all ${type}s in the Recycle Bin`;
    if (!window.confirm(`Are you absolutely sure you want to permanently empty ${targetLabel}? All deleted records will be permanently erased.`)) return;
    try {
      setRecycleActionLoading(true);
      const res = await emptyAdminRecycleBin(token, type);
      toast.success(res.message || "Recycle bin emptied successfully.");
      await loadRecycleBin();
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to empty recycle bin");
    } finally {
      setRecycleActionLoading(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [
        metricsRes,
        usersRes,
        paymentsRes,
        propertyRes,
        leadsRes,
        customerRequestsRes,
        leadUnlocksRes,
        leadPriceRes,
        manualPayRes,
        roleReqRes,
        recycleBinRes,
        visitorLeadsRes,
      ] = await Promise.allSettled([
        fetchAdminMetrics(token),
        fetchAdminUsers(token, { limit: 200 }),
        fetchAdminPayments(token, {
          limit: 50,
          ...(paymentPlanFilter !== "all" ? { planId: paymentPlanFilter } : {}),
        }),
        fetchAdminPropertyApplications(token, { status: "all", limit: 100 }),
        fetchAdminLeads(token, { limit: 50 }),
        fetchAdminCustomerRequests(token, { limit: 50 }),
        fetchAdminLeadUnlocks(token, { limit: 50 }),
        fetchAdminLeadPrice(token),
        fetchAdminPaymentRequests(token),
        fetchAdminRoleChangeRequests(token),
        fetchAdminRecycleBin(token),
        fetchAdminVisitorLeads(token, { limit: 200 }),
      ]);

      if (metricsRes.status === "fulfilled") setMetrics(metricsRes.value);
      if (usersRes.status === "fulfilled") setUsers(usersRes.value.items || []);
      if (paymentsRes.status === "fulfilled") {
        setPayments(paymentsRes.value.items || []);
        setPaymentPlanOptions(paymentsRes.value.planOptions || []);
      }
      if (propertyRes.status === "fulfilled") setPropertyListings(propertyRes.value.items || []);
      if (leadsRes.status === "fulfilled") setLeads(leadsRes.value.items || []);
      if (customerRequestsRes.status === "fulfilled") setCustomerRequests(customerRequestsRes.value.items || []);
      if (leadUnlocksRes.status === "fulfilled") setLeadUnlocks(leadUnlocksRes.value.items || []);
      if (leadPriceRes.status === "fulfilled") setLeadPrice(Number(leadPriceRes.value.value || 200));
      if (manualPayRes.status === "fulfilled") setPaymentRequests(manualPayRes.value.items || []);
      if (roleReqRes.status === "fulfilled") setRoleChangeRequests(roleReqRes.value.items || []);
      if (recycleBinRes.status === "fulfilled") {
        setRecycleBinData(recycleBinRes.value || { items: [], counts: { total: 0, users: 0, properties: 0, leads: 0, requests: 0 } });
      }
      if (visitorLeadsRes.status === "fulfilled") {
        setVisitorLeads(visitorLeadsRes.value.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, [paymentPlanFilter, token]);

  useEffect(() => {
    load();
  }, [load]);

  const loadVisitorLeads = useCallback(async () => {
    try {
      const res = await fetchAdminVisitorLeads(token, { limit: 200 });
      setVisitorLeads(res.items || []);
    } catch {
      // keep existing items on transient error
    }
  }, [token]);

  useEffect(() => {
    if (activeTab === "recycle-bin") {
      loadRecycleBin();
    } else if (activeTab === "activity-log") {
      loadActivityLogs();
    } else if (activeTab === "website-forms") {
      loadVisitorLeads();
    }
  }, [activeTab, loadRecycleBin, loadActivityLogs, loadVisitorLeads]);

  useEffect(() => {
    if (activeTab !== "activity-log" || !activityAutoRefresh) return;
    const interval = setInterval(() => {
      loadActivityLogs();
    }, 15000);
    return () => clearInterval(interval);
  }, [activeTab, activityAutoRefresh, loadActivityLogs]);

  useEffect(() => {
    if (selectedUser) {
      fetchProperties({ ownerId: selectedUser._id, status: "all" }, token)
        .then((res) => setUserProperties(res.items || []))
        .catch(() => setUserProperties([]));
    } else {
      setUserProperties([]);
    }
  }, [selectedUser, token]);

  const filteredUsers = useMemo(() => users.filter((u) => {
    const q = userSearch.toLowerCase();
    const matchesSearch =
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.phone && u.phone.includes(userSearch));
    const matchesRole = filterRole === "all" || u.role === filterRole;
    const matchesStatus = filterStatus === "all" || (u.status || "active") === filterStatus;
    return matchesSearch && matchesRole && matchesStatus;
  }), [users, userSearch, filterRole, filterStatus]);

  const filteredPropertyListings = useMemo(() => {
    let list = propertyListings.filter((p) => {
      const q = propertySearch.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (p.title || "").toLowerCase().includes(q) ||
        (p.location?.city || "").toLowerCase().includes(q) ||
        (p.location?.area || "").toLowerCase().includes(q) ||
        (p.location?.address || "").toLowerCase().includes(q) ||
        (p.ownerId?.name || "").toLowerCase().includes(q) ||
        (p.ownerId?.email || "").toLowerCase().includes(q) ||
        (p.ownerId?.phone || "").includes(q) ||
        (p.propertyType || "").toLowerCase().includes(q);

      const matchesType =
        propertyTypeFilter === "all" ||
        (() => {
          const selected = propertyTypeFilter.toLowerCase();
          const current = (p.propertyType || "").toLowerCase();
          if (current === selected) return true;
          if (selected === "plot" && (current === "plot" || current === "empty land" || current === "land" || current === "plot for rent")) return true;
          if (selected === "villa" && current === "villa") return true;
          if (selected === "flat" && (current === "flat" || current === "apartment")) return true;
          if (selected === "apartment" && (current === "apartment" || current === "flat")) return true;
          if ((selected === "independent house" || selected === "house" || selected === "individual house") && (current.includes("house") || current === "independent house" || current === "individual house")) return true;
          if (selected.includes("commercial") && (current.includes("commercial") || current === "office")) return true;
          if (selected.includes("rental income") && current.includes("rental income")) return true;
          if ((selected === "farmland" || selected === "farm land") && (current === "farmland" || current === "farm land")) return true;
          if ((selected === "agri land" || selected === "agricultural land" || selected === "agricultural") && (current.includes("agri") || current.includes("agricultural"))) return true;
          if ((selected.includes("warehouse") || selected.includes("industry")) && (current.includes("warehouse") || current.includes("industry") || current.includes("industrial") || current.includes("industrial shed"))) return true;
          if (selected === "rent" && current.includes("rent")) return true;
          if (selected === "pg" && current === "pg") return true;
          return current === selected;
        })();
      const matchesStatus = propertyStatusFilter === "all" || (p.status || "approved") === propertyStatusFilter;

      const matchesIntent =
        propertyIntentFilter === "all" ||
        (p.listingType || p.intent || "sale").toLowerCase() === propertyIntentFilter.toLowerCase();

      const matchesApproval =
        propertyApprovalFilter === "all" ||
        (propertyApprovalFilter === "hntda" && (p.hntdaApproved || p.approvals?.hntda)) ||
        (propertyApprovalFilter === "dtcp" && (p.dtcpApproved || p.approvals?.dtcp)) ||
        (propertyApprovalFilter === "rera" && (p.reraApproved || p.approvals?.rera));

      const matchesFacing =
        propertyFacingFilter === "all" ||
        (p.facing || "").toLowerCase() === propertyFacingFilter.toLowerCase();

      return matchesSearch && matchesType && matchesStatus && matchesIntent && matchesApproval && matchesFacing;
    });

    if (propertySortOrder === "price-low") {
      list.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    } else if (propertySortOrder === "price-high") {
      list.sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    } else if (propertySortOrder === "oldest") {
      list.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    } else {
      list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    return list;
  }, [
    propertyListings,
    propertySearch,
    propertyTypeFilter,
    propertyStatusFilter,
    propertyIntentFilter,
    propertyApprovalFilter,
    propertyFacingFilter,
    propertySortOrder,
  ]);

  const filteredPaymentRequests = useMemo(() => {
    return paymentRequests.filter((req) => {
      const q = paymentRequestSearch.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (req.name || "").toLowerCase().includes(q) ||
        (req.email || "").toLowerCase().includes(q) ||
        (req.phone || "").includes(q) ||
        (req.selectedPlan || "").toLowerCase().includes(q) ||
        (req.transactionId || "").toLowerCase().includes(q) ||
        (req.paymentMethod || "").toLowerCase().includes(q);

      const matchesStatus = paymentRequestStatusFilter === "all" || req.status === paymentRequestStatusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [paymentRequests, paymentRequestSearch, paymentRequestStatusFilter]);

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      const q = paymentSearch.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (p.userId?.name || "").toLowerCase().includes(q) ||
        (p.userId?.email || "").toLowerCase().includes(q) ||
        (p.planId?.name || "").toLowerCase().includes(q) ||
        (p.status || "").toLowerCase().includes(q);

      return matchesSearch;
    });
  }, [payments, paymentSearch]);

  const filteredLeads = useMemo(() => {
    return leads.filter((item) => {
      const q = leadSearch.toLowerCase().trim();
      const name = item.userId?.name || item.contactInfo?.name || "";
      const email = item.userId?.email || item.contactInfo?.email || "";
      const phone = item.userId?.phone || item.contactInfo?.phone || "";
      const title = item.propertyId?.title || "";

      const matchesSearch =
        !q ||
        name.toLowerCase().includes(q) ||
        email.toLowerCase().includes(q) ||
        phone.includes(q) ||
        title.toLowerCase().includes(q);

      const matchesStatus = leadStatusFilter === "all" || item.status === leadStatusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [leads, leadSearch, leadStatusFilter]);

  const filteredCustomerRequests = useMemo(() => {
    return customerRequests.filter((item) => {
      const q = leadSearch.toLowerCase().trim();
      const name = item.customerName || item.customerId?.name || "";
      const email = item.customerEmail || item.customerId?.email || "";
      const phone = item.customerPhone || item.customerId?.phone || "";
      const cat = formatCustomerRequestLabel(item);

      const matchesSearch =
        !q ||
        name.toLowerCase().includes(q) ||
        email.toLowerCase().includes(q) ||
        phone.includes(q) ||
        cat.toLowerCase().includes(q);

      const matchesStatus = leadStatusFilter === "all" || item.status === leadStatusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [customerRequests, leadSearch, leadStatusFilter]);

  const filteredLeadUnlocks = useMemo(() => {
    return leadUnlocks.filter((item) => {
      const q = leadSearch.toLowerCase().trim();
      const name = item.customerId?.name || "";
      const email = item.customerId?.email || "";

      const matchesSearch =
        !q ||
        name.toLowerCase().includes(q) ||
        email.toLowerCase().includes(q);

      const matchesStatus = leadStatusFilter === "all" || item.status === leadStatusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [leadUnlocks, leadSearch, leadStatusFilter]);

  const inquiryNewCount = leads.filter((item) => item.status === "pending").length;
  const customerRequestNewCount = customerRequests.filter((item) => item.status === "open").length;
  const leadUnlockNewCount = leadUnlocks.filter((item) => item.status === "created").length;
  const leadQueueCount = inquiryNewCount + customerRequestNewCount + leadUnlockNewCount;

  const pendingPaymentReqCount = paymentRequests.filter((r) => r.status === "pending").length;
  const pendingRoleReqCount = roleChangeRequests.filter((r) => r.status === "pending").length;
  const tabs = useMemo(
    () => [
      { id: "overview", label: "Overview", icon: ChartBarIcon },
      { id: "users", label: "Users", icon: UsersIcon, badge: metrics.users || users.length || 0 },
      { id: "role-requests", label: "User Type Requests", icon: UsersIcon, badge: pendingRoleReqCount > 0 ? `${pendingRoleReqCount} NEW` : roleChangeRequests.length },
      { id: "properties", label: "Properties", icon: HomeModernIcon, badge: propertyListings.length || metrics.properties || 0 },
      { id: "leads", label: "Requests & Leads", icon: ChatBubbleLeftRightIcon, badge: inquiryNewCount > 0 ? `${inquiryNewCount} NEW` : leadQueueCount },
      { id: "payment-requests", label: "Payment Requests", icon: TicketIcon, badge: pendingPaymentReqCount > 0 ? `${pendingPaymentReqCount} NEW` : paymentRequests.length },
      { id: "payments", label: "Payments", icon: BanknotesIcon, badge: payments.length },
      { id: "website-forms", label: "Website Form Details", icon: UsersIcon, badge: visitorLeads.length },
      { id: "recycle-bin", label: "Recycle Bin", icon: TrashIcon, badge: recycleBinData.counts?.total > 0 ? `${recycleBinData.counts.total}` : null },
      { id: "activity-log", label: "Live Tracker", icon: ActivityIcon, badge: "LIVE" },
      { id: "settings", label: "Settings", icon: Cog6ToothIcon },
    ],
    [inquiryNewCount, leadQueueCount, metrics.properties, metrics.users, paymentRequests.length, payments.length, pendingPaymentReqCount, pendingRoleReqCount, propertyListings.length, recycleBinData.counts?.total, roleChangeRequests.length, users.length, visitorLeads.length]
  );

  const leadViews = useMemo(
    () => [
      {
        id: "inquiries",
        label: "Inquiry Leads",
        total: leads.length,
        newCount: inquiryNewCount,
      },
      {
        id: "requirements",
        label: "Property Requests",
        total: customerRequests.length,
        newCount: customerRequestNewCount,
      },
      {
        id: "unlocks",
        label: "Lead Unlocks",
        total: leadUnlocks.length,
        newCount: leadUnlockNewCount,
      },
    ],
    [customerRequestNewCount, customerRequests.length, inquiryNewCount, leadUnlockNewCount, leadUnlocks.length, leads.length]
  );

  const openProperty = (property) => {
    navigate(getPropertyPath(property));
  };

  const onDeleteProperty = async (propertyId, propertyTitle) => {
    if (!window.confirm(`Move "${propertyTitle}" to the Recycle Bin? It can be restored at any time.`)) return;

    try {
      await deleteProperty(token, propertyId);
      toast.success("Property moved to Recycle Bin");
      setPropertyListings((current) => current.filter((item) => item._id !== propertyId));
      setUserProperties((current) => current.filter((item) => item._id !== propertyId));
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to delete property");
    }
  };

  const handleModerateLead = async (leadId, status) => {
    try {
      await updateLeadApproval(token, leadId, status);
      toast.success(`Contact request ${status} successfully`);
      const updated = await fetchAdminLeads(token);
      setLeads(updated.items || []);
      if (selectedLeadItem?.item?._id === leadId) {
        setSelectedLeadItem((prev) => (prev ? { ...prev, item: { ...prev.item, status } } : null));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update lead status");
    }
  };

  const saveLeadPrice = async () => {
    try {
      await updateAdminLeadPrice(token, Number(leadPrice || 0));
      toast.success("Lead unlock price updated");
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to update lead price");
    }
  };

  const onToggleUserStatus = async (user) => {
    const newStatus = user.status === "deactivated" ? "active" : "deactivated";
    if (!window.confirm(`Are you sure you want to ${newStatus} ${user.name}?`)) return;
    try {
      await toggleUserStatus(token, user._id, newStatus);
      toast.success(`User has been ${newStatus}`);
      setSelectedUser({ ...user, status: newStatus });
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to change user status");
    }
  };

  const onDeleteUser = async (user) => {
    if (!window.confirm(`Move user "${user.name}" to the Recycle Bin? Their account and listings will be safely archived and can be restored at any time.`)) return;
    try {
      await deleteAdminUser(token, user._id);
      toast.success(`User "${user.name}" moved to Recycle Bin`);
      setSelectedUser(null);
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to delete user");
    }
  };

  const onUpdateUserRole = async (user, newRole) => {
    try {
      await updateUserRole(token, user._id, newRole);
      toast.success(`User role updated to ${newRole}`);
      if (selectedUser && selectedUser._id === user._id) {
        setSelectedUser({ ...selectedUser, role: newRole });
      }
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to update role");
    }
  };

  const onApproveRoleRequest = async (reqId) => {
    try {
      const res = await approveAdminRoleChangeRequest(token, reqId);
      toast.success(res.message || "Role change request approved!");
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to approve role change");
    }
  };

  const onRejectRoleRequest = async (reqId) => {
    const note = window.prompt("Optional rejection note for user:");
    if (note === null) return;
    try {
      const res = await rejectAdminRoleChangeRequest(token, reqId, note);
      toast.success(res.message || "Role change request rejected");
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to reject request");
    }
  };

  const onDeleteLeadItem = async (type, item) => {
    const itemName = type === "inquiries"
      ? `Inquiry Lead from ${item.userId?.name || item.contactInfo?.name || "N/A"}`
      : type === "requirements"
        ? `Property Request from ${item.customerName || "N/A"}`
        : `Lead Unlock for ${item.customerId?.name || "N/A"}`;

    if (!window.confirm(`Move "${itemName}" to the Recycle Bin? It can be restored at any time.`)) return;

    try {
      if (type === "inquiries") {
        await deleteAdminLead(token, item._id);
      } else if (type === "requirements") {
        await deleteAdminCustomerRequest(token, item._id);
      } else if (type === "unlocks") {
        await deleteAdminLeadUnlock(token, item._id);
      }
      toast.success("Item moved to Recycle Bin");
      setSelectedLeadItem(null);
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to delete item");
    }
  };

  const onSaveNotes = async () => {
    try {
      await updateAdminUserNotes(token, selectedUser._id, tempNotes);
      toast.success("Notes saved");
      setSelectedUser({ ...selectedUser, adminNotes: tempNotes });
      setEditingNotes(false);
      load();
    } catch {
      toast.error("Failed to save notes");
    }
  };

  const openUserModal = (u) => {
    setSelectedUser(u);
    setTempNotes(u.adminNotes || "");
    setEditingNotes(false);
  };

  const openLeadModal = (type, item) => {
    setSelectedLeadItem({ type, item });
  };

  const openEmailModal = (target) => {
    setEmailTarget(target);
    setEmailSubject("");
    setEmailMessage("");
    setEmailModalOpen(true);
  };

  const onSendEmail = async (e) => {
    e.preventDefault();
    try {
      setSendingEmail(true);
      const payload = {
        subject: emailSubject,
        message: emailMessage,
        isBroadcast: emailTarget === "all",
        userIds: emailTarget === "all" ? [] : [emailTarget],
      };
      const res = await sendAdminEmail(token, payload);
      toast.success(res.message || "Email sent successfully!");
      setEmailModalOpen(false);
    } catch (error) {
      console.error(error);
      const errMsg = error.response?.data?.message || error.message || "Failed to send email";
      toast.error(errMsg);
    } finally {
      setSendingEmail(false);
    }
  };

  const handleApprovePayment = async (requestId) => {
    try {
      await approveAdminPaymentRequest(token, requestId, {
        approvedPlan,
        durationDays: Number(durationDays),
        expiryDate: customExpiryDate || undefined,
        adminNotes,
      });
      toast.success("Payment request approved successfully!");
      setShowApproveModal(false);
      setModeratingPaymentRequest(null);
      setAdminNotes("");
      setCustomExpiryDate("");
      setDurationDays("30");
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || error.message || "Approval failed");
    }
  };

  const handleRejectPayment = async (requestId) => {
    if (!rejectionReason.trim()) {
      return toast.error("Rejection reason is required");
    }
    try {
      await rejectAdminPaymentRequest(token, requestId, {
        reason: rejectionReason,
        adminNotes,
      });
      toast.success("Payment request rejected successfully!");
      setShowRejectModal(false);
      setModeratingPaymentRequest(null);
      setRejectionReason("");
      setAdminNotes("");
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || error.message || "Rejection failed");
    }
  };

  const activeLeadView = leadViews.find((item) => item.id === leadView) || leadViews[0];

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-50 pt-6">
        <div className="mx-auto max-w-7xl px-4 py-8 md:px-8">
          <Loader text="Loading admin dashboard..." />
        </div>
      </main>
    );
  }

  return (
    <>
    <DashboardSidebar
      title="Admin Panel"
      subtitle="Platform Control"
      description="Manage users, listings, leads, payments, and settings from one clean control center."
      rootClassName="lg:h-full lg:min-h-0 lg:overflow-hidden"
      asideClassName="lg:top-0 lg:h-full lg:overflow-hidden"
      mainClassName="lg:h-full lg:overflow-y-auto"
      contentClassName="lg:space-y-0 lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:gap-6 lg:overflow-hidden"
      hideLogo={true}

      navItems={tabs.map((tab) => ({
        key: tab.id,
        label: tab.label,
        icon: <tab.icon className="h-4 w-4" />,
        badge: tab.badge,
        active: activeTab === tab.id,
        onClick: handleTabChange,
      }))}
    >
        {activeTab === "overview" && (
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {overviewStats.map(({ key, label, value, icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => handleTabChange(key)}
                className="dashboard-stat p-5 text-left transition-all duration-200 hover:-translate-y-1 hover:border-slate-300 hover:shadow-md cursor-pointer group w-full"
              >
                <div className="flex items-center justify-between gap-3 text-slate-700">
                  <div className="flex items-center gap-3">
                    <div className="rounded-full bg-slate-100 p-2.5 group-hover:bg-slate-900 group-hover:text-white transition-colors">
                      {icon}
                    </div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500 group-hover:text-slate-900">{label}</p>
                  </div>
                  <span className="text-xs font-bold text-slate-400 group-hover:text-orange-600 transition-colors">View →</span>
                </div>
                <p className="mt-5 text-4xl font-extrabold text-slate-900">{value}</p>
              </button>
            ))}
          </section>
        )}

        {activeTab === "settings" && (
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto pr-1">
            <section className="dashboard-shell p-5">
              <h2 className="text-lg font-bold text-slate-900">Lead Unlock Pricing Control</h2>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <input
                  type="number"
                  min="0"
                  className="soft-input w-44 rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  value={leadPrice}
                  onChange={(e) => setLeadPrice(e.target.value)}
                />
                <button onClick={saveLeadPrice} className="dashboard-primary px-6 py-2 text-sm">
                  Save Price
                </button>
                <span className="text-sm text-slate-600">Default is Rs. 200 per lead lock.</span>
              </div>
            </section>
            <PropertyPostingForm heading="Post Live Property (Admin)" onSuccess={load} />
          </div>
        )}

        {activeTab === "users" && (
          <article className="dashboard-shell relative flex min-h-0 flex-1 flex-col p-6">
            <div className="mb-4 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="inline-flex items-center gap-2 text-lg font-bold text-slate-900"><UsersIcon className="h-5 w-5 text-slate-700" />Registered Users ({metrics.users || users.length})</h2>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => openEmailModal("all")} className="dashboard-primary px-3 py-2 text-xs">
                    <EnvelopeIcon className="h-4 w-4" />
                    Broadcast Email
                  </button>
                  <button onClick={exportToExcel} className="dashboard-secondary px-3 py-2 text-xs">
                    <ArrowDownTrayIcon className="h-4 w-4" />
                    Export CSV
                  </button>
                </div>
              </div>
              <div className="flex w-full flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  placeholder="Search users by name, email, phone..."
                  className="dashboard-control flex-1 text-sm"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
                <button
                  onClick={() => setShowFilters(!showFilters)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-all ${showFilters ? "dashboard-primary" : "dashboard-secondary"}`}
                >
                  <AdjustmentsHorizontalIcon className="h-4 w-4" />
                  Filter
                </button>
              </div>

              {showFilters && (
                <div className="dashboard-subpanel flex flex-wrap gap-3 p-4">
                  <div className="min-w-[120px] flex-1">
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">Filter by Role</label>
                    <select
                      className="dashboard-control text-sm"
                      value={filterRole}
                      onChange={(e) => setFilterRole(e.target.value)}
                    >
                      <option value="all">All Roles</option>
                      <option value="customer">Customer</option>
                      <option value="seller">Seller</option>
                      <option value="agent">Agent / Media</option>
                      <option value="broker">Developer</option>
                      <option value="builder">Builder</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                  <div className="min-w-[120px] flex-1">
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">Filter by Status</label>
                    <select
                      className="dashboard-control text-sm"
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value)}
                    >
                      <option value="all">All Status</option>
                      <option value="active">Active</option>
                      <option value="deactivated">Deactivated</option>
                    </select>
                  </div>
                  <button
                    onClick={() => { setFilterRole("all"); setFilterStatus("all"); setUserSearch(""); }}
                    className="self-end px-2 py-1 text-[10px] font-bold text-slate-500 hover:text-slate-900"
                  >
                    Clear All
                  </button>
                </div>
              )}
            </div>
            <div className="min-h-0 overflow-auto rounded-[1.5rem] border border-slate-200/70">
              <table className="dashboard-table min-w-full text-left text-sm">
                <thead className="whitespace-nowrap">
                  <tr>
                    <th>Name / Email</th>
                    <th>User Type / Role</th>
                    <th>Status</th>
                    <th>Joined Date & Time</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => (
                    <tr key={u._id} className="align-middle transition">
                      <td>
                        <p className="font-semibold">{u.name}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                        {u.phone && <p className="text-xs text-slate-400">{u.phone}</p>}
                      </td>
                      <td>
                        <select
                          value={u.role || "buyer"}
                          onChange={(e) => onUpdateUserRole(u, e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-sm transition hover:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400 capitalize cursor-pointer"
                        >
                          <option value="buyer">Buyer</option>
                          <option value="seller">Seller / Owner</option>
                          <option value="agent">Agent / Media</option>
                          <option value="broker">Broker / Developer</option>
                          <option value="builder">Builder</option>
                          <option value="customer">Customer</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${u.status === "deactivated" ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>
                          {u.status || "active"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-xs text-slate-600">
                        <p className="font-semibold text-slate-800">{formatAdminDate(u.createdAt)}</p>
                        <p className="text-[11px] text-slate-400">{formatAdminTime(u.createdAt)}</p>
                      </td>
                      <td className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={() => openUserModal(u)} className="dashboard-secondary px-3 py-1 text-xs">
                            View Details
                          </button>
                          <button
                            onClick={() => onDeleteUser(u)}
                            title="Move user to Recycle Bin"
                            className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 hover:text-red-700 transition"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        )}

        {activeTab === "role-requests" && (
          <article className="dashboard-shell flex min-h-0 flex-1 flex-col p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">User Type / Role Change Requests ({roleChangeRequests.length})</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Review and approve requests from users who want to change their user role (e.g. registered as Agent by mistake).
                </p>
              </div>
              <div className="dashboard-chip">
                {roleChangeRequests.filter((r) => r.status === "pending").length} pending approval
              </div>
            </div>

            <div className="mt-5 min-h-0 flex-1 overflow-auto rounded-[1.5rem] border border-slate-200/70">
              <table className="dashboard-table min-w-full text-left text-sm">
                <thead className="whitespace-nowrap">
                  <tr>
                    <th>User Info</th>
                    <th>Current Role</th>
                    <th>Requested Role</th>
                    <th>Reason</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {roleChangeRequests.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500 italic">
                        No role change requests submitted yet.
                      </td>
                    </tr>
                  ) : (
                    roleChangeRequests.map((req) => (
                      <tr key={req._id} className="align-middle transition">
                        <td>
                          <p className="font-semibold">{req.userId?.name || "N/A"}</p>
                          <p className="text-xs text-slate-500">{req.userId?.email || ""}</p>
                          <p className="text-xs text-slate-500">{req.userId?.phone || ""}</p>
                        </td>
                        <td className="capitalize font-medium text-slate-700">{req.currentRole}</td>
                        <td className="capitalize font-bold text-indigo-700">{req.requestedRole}</td>
                        <td className="max-w-xs text-xs text-slate-600">{req.reason || <span className="italic text-slate-400">No reason specified</span>}</td>
                        <td className="whitespace-nowrap text-xs text-slate-500">{formatAdminDate(req.createdAt)}</td>
                        <td>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            req.status === "approved"
                              ? "bg-green-100 text-green-700"
                              : req.status === "rejected"
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-800 animate-pulse"
                          }`}>
                            {req.status}
                          </span>
                        </td>
                        <td className="text-right whitespace-nowrap">
                          {req.status === "pending" ? (
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => onApproveRoleRequest(req._id)}
                                className="rounded-lg bg-green-600 px-3 py-1 text-xs font-bold text-white shadow hover:bg-green-700 transition"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => onRejectRoleRequest(req._id)}
                                className="rounded-lg bg-red-600 px-3 py-1 text-xs font-bold text-white shadow hover:bg-red-700 transition"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 italic">Resolved</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </article>
        )}

        {activeTab === "payment-requests" && (
          <article className="dashboard-shell flex min-h-0 flex-1 flex-col p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Payment Verification Requests ({filteredPaymentRequests.length})</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Moderating manual QR-based payment requests and subscription updates.
                </p>
              </div>
              <div className="dashboard-chip">
                {paymentRequests.filter((r) => r.status === "pending").length} pending approval
              </div>
            </div>

            {/* Filter Bar */}
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="text"
                placeholder="Search payment requests by user name, email, phone, plan, UTR/Txn ID..."
                className="dashboard-control flex-1 text-sm"
                value={paymentRequestSearch}
                onChange={(e) => setPaymentRequestSearch(e.target.value)}
              />
              <select
                className="dashboard-control w-full sm:w-44 text-sm"
                value={paymentRequestStatusFilter}
                onChange={(e) => setPaymentRequestStatusFilter(e.target.value)}
              >
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
              {(paymentRequestSearch || paymentRequestStatusFilter !== "all") && (
                <button
                  onClick={() => {
                    setPaymentRequestSearch("");
                    setPaymentRequestStatusFilter("all");
                  }}
                  className="px-2 py-1 text-xs font-bold text-slate-500 hover:text-slate-900"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="mt-4 min-h-0 overflow-auto rounded-[1.5rem] border border-slate-200/70 text-sm">
              <table className="dashboard-table min-w-full text-left">
                <thead className="whitespace-nowrap">
                  <tr className="border-b border-clay">
                    <th className="py-2.5 px-3">User Info</th>
                    <th className="py-2.5 px-3">Requested Plan</th>
                    <th className="py-2.5 px-3">Amount</th>
                    <th className="py-2.5 px-3">Transaction ID / Method</th>
                    <th className="py-2.5 px-3">Payment Date</th>
                    <th className="py-2.5 px-3">Screenshot</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPaymentRequests.map((req) => (
                    <tr key={req._id} className="border-b border-clay/60 align-top">
                      <td className="py-3 px-3">
                        <p className="font-semibold text-slate-900">{req.name}</p>
                        <p className="text-xs text-slate-500">{req.email}</p>
                        <p className="text-xs text-slate-500">{req.phone}</p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-slate-900">{req.selectedPlan}</p>
                        {req.status === "approved" && req.approvedPlan && req.approvedPlan !== req.selectedPlan && (
                          <p className="text-[10px] text-emerald-600">Approved as: {req.approvedPlan}</p>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono font-medium">Rs. {req.amountPaid}</td>
                      <td className="py-3 px-3">
                        <p className="font-mono text-xs text-slate-800">{req.transactionId}</p>
                        <p className="text-[10px] uppercase font-bold text-slate-400">{req.paymentMethod}</p>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">
                        {new Date(req.paymentDate).toLocaleDateString("en-IN")}
                      </td>
                      <td className="py-3 px-3">
                        {req.screenshot ? (
                          <a
                            href={req.screenshot}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline font-semibold"
                          >
                            <ArrowDownTrayIcon className="h-3 w-3" /> View Proof
                          </a>
                        ) : (
                          <span className="text-xs text-slate-400 italic">No proof</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {req.status === "pending" && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">
                            Pending
                          </span>
                        )}
                        {req.status === "approved" && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                            Approved
                          </span>
                        )}
                        {req.status === "rejected" && (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
                            Rejected
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        {req.status === "pending" ? (
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => {
                                setModeratingPaymentRequest(req);
                                setApprovedPlan(req.selectedPlan);
                                setDurationDays("30");
                                setCustomExpiryDate("");
                                setAdminNotes("");
                                setShowApproveModal(true);
                              }}
                              className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => {
                                setModeratingPaymentRequest(req);
                                setRejectionReason("");
                                setAdminNotes("");
                                setShowRejectModal(true);
                              }}
                              className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 italic">Moderated</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredPaymentRequests.length === 0 && (
                    <tr>
                      <td colSpan="8" className="py-12 text-center text-slate-400 text-sm">
                        No payment verification requests found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </article>
        )}

        {activeTab === "payments" && (
          <article className="dashboard-shell flex min-h-0 flex-1 flex-col p-6">
            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Platform Payments ({filteredPayments.length})</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Search payments by user name, email, plan name, or filter by plan.
                </p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <input
                  type="text"
                  placeholder="Search user name, email, plan name..."
                  className="dashboard-control text-sm sm:w-64"
                  value={paymentSearch}
                  onChange={(e) => setPaymentSearch(e.target.value)}
                />
                <select
                  value={paymentPlanFilter}
                  onChange={(event) => setPaymentPlanFilter(event.target.value)}
                  className="dashboard-control text-sm sm:w-52"
                >
                  <option value="all">All plans</option>
                  {paymentPlanOptions.map((plan) => (
                    <option key={plan._id} value={plan._id}>
                      {plan.name}
                    </option>
                  ))}
                </select>
                {(paymentSearch || paymentPlanFilter !== "all") && (
                  <button
                    onClick={() => {
                      setPaymentSearch("");
                      setPaymentPlanFilter("all");
                    }}
                    className="px-2 py-1 text-xs font-bold text-slate-500 hover:text-slate-900"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <div className="mt-3 min-h-0 overflow-auto rounded-[1.5rem] border border-slate-200/70 text-sm">
              <table className="dashboard-table min-w-full text-left">
                <thead className="whitespace-nowrap">
                  <tr className="border-b border-clay">
                    <th className="py-2">User</th>
                    <th className="py-2">Plan</th>
                    <th className="py-2">Amount</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPayments.map((p) => (
                    <tr key={p._id} className="border-b border-clay/60 align-top">
                      <td className="py-2">{p.userId?.name || "Unknown"}</td>
                      <td className="py-2 font-semibold">{p.planId?.name || "Unknown Plan"}</td>
                      <td className="py-2">Rs. {p.amount || 0}</td>
                      <td className="py-2 capitalize font-semibold">{p.status}</td>
                      <td className="py-2">{new Date(p.createdAt).toLocaleDateString("en-IN")}</td>
                    </tr>
                  ))}
                  {filteredPayments.length === 0 && (
                    <tr>
                      <td colSpan="5" className="py-12 text-center text-sm text-slate-500">
                        No payments found for the selected search/filter criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </article>
        )}

        {activeTab === "properties" && (
          <section className="dashboard-shell flex min-h-0 flex-1 flex-col p-6">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Posted Properties ({filteredPropertyListings.length})</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Search by title, location, city, owner name/email, or filter by property type & status.
                </p>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="mt-4 flex flex-col gap-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <input
                  type="text"
                  placeholder="Search properties by title, city, area, owner name/email/phone..."
                  className="dashboard-control flex-1 text-sm"
                  value={propertySearch}
                  onChange={(e) => setPropertySearch(e.target.value)}
                />
                <select
                  className="dashboard-control w-full sm:w-40 text-sm"
                  value={propertySortOrder}
                  onChange={(e) => setPropertySortOrder(e.target.value)}
                >
                  <option value="newest">Sort: Newest</option>
                  <option value="oldest">Sort: Oldest</option>
                  <option value="price-low">Price: Low to High</option>
                  <option value="price-high">Price: High to Low</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <select
                  className="dashboard-control w-full sm:w-48 text-sm"
                  value={propertyTypeFilter}
                  onChange={(e) => setPropertyTypeFilter(e.target.value)}
                >
                  <option value="all">All Property Types</option>
                  <option value="plot">Plot</option>
                  <option value="villa">Villa</option>
                  <option value="flat">Flat</option>
                  <option value="apartment">Apartment</option>
                  <option value="independent house">Independent House</option>
                  <option value="commercial land / building">Commercial Land / Building</option>
                  <option value="rental income building">Rental Income Building</option>
                  <option value="farmland">Farm Land</option>
                  <option value="agricultural land">Agricultural Land</option>
                  <option value="warehouse / industry">Warehouse / Industry</option>
                  <option value="rent">House / Property for Rent</option>
                  <option value="pg">PG</option>
                </select>

                <select
                  className="dashboard-control w-full sm:w-36 text-sm"
                  value={propertyIntentFilter}
                  onChange={(e) => setPropertyIntentFilter(e.target.value)}
                >
                  <option value="all">All Purpose</option>
                  <option value="buy">Sale / Buy</option>
                  <option value="rent">Rent</option>
                </select>

                <select
                  className="dashboard-control w-full sm:w-40 text-sm"
                  value={propertyApprovalFilter}
                  onChange={(e) => setPropertyApprovalFilter(e.target.value)}
                >
                  <option value="all">All Approvals</option>
                  <option value="hntda">HNTDA Approved</option>
                  <option value="dtcp">DTCP Approved</option>
                  <option value="rera">RERA Approved</option>
                </select>

                <select
                  className="dashboard-control w-full sm:w-36 text-sm"
                  value={propertyFacingFilter}
                  onChange={(e) => setPropertyFacingFilter(e.target.value)}
                >
                  <option value="all">All Facing</option>
                  <option value="east">East</option>
                  <option value="west">West</option>
                  <option value="north">North</option>
                  <option value="south">South</option>
                  <option value="north east">North East</option>
                  <option value="north west">North West</option>
                  <option value="south east">South East</option>
                  <option value="south west">South West</option>
                </select>

                <select
                  className="dashboard-control w-full sm:w-36 text-sm"
                  value={propertyStatusFilter}
                  onChange={(e) => setPropertyStatusFilter(e.target.value)}
                >
                  <option value="all">All Status</option>
                  <option value="approved">Approved</option>
                  <option value="pending">Pending</option>
                  <option value="rejected">Rejected</option>
                </select>

                {(propertySearch ||
                  propertyTypeFilter !== "all" ||
                  propertyStatusFilter !== "all" ||
                  propertyIntentFilter !== "all" ||
                  propertyApprovalFilter !== "all" ||
                  propertyFacingFilter !== "all" ||
                  propertySortOrder !== "newest") && (
                  <button
                    onClick={() => {
                      setPropertySearch("");
                      setPropertyTypeFilter("all");
                      setPropertyStatusFilter("all");
                      setPropertyIntentFilter("all");
                      setPropertyApprovalFilter("all");
                      setPropertyFacingFilter("all");
                      setPropertySortOrder("newest");
                    }}
                    className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 transition"
                  >
                    Clear All Filters
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4 min-h-0 overflow-auto rounded-[1.5rem] border border-slate-200/70">
              <table className="dashboard-table min-w-full text-left text-sm">
                <thead className="whitespace-nowrap bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">Image</th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">Property</th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">Location</th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">Posted By</th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">Posted Date & Time</th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">Status</th>
                    <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPropertyListings.map((p) => (
                    <tr key={p._id} className="border-b border-slate-100 align-middle hover:bg-slate-50/50">
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <button type="button" onClick={() => openProperty(p)} className="block">
                          <img
                            src={p.images?.[0] || PROPERTY_PLACEHOLDER_IMAGE}
                            alt={getPropertyImageAlt(p)}
                            className="h-11 w-11 rounded-lg border border-slate-200 object-cover"
                            loading="lazy"
                            decoding="async"
                          />
                        </button>
                      </td>
                      <td className="px-4 py-3.5">
                        <button type="button" onClick={() => openProperty(p)} className="text-left transition hover:text-orange-600">
                          <p className="font-bold text-slate-900 leading-snug">{p.title}</p>
                          <p className="text-xs font-semibold text-slate-500 mt-0.5">
                            Rs. {Number(p.price || 0).toLocaleString("en-IN")} · {p.propertyType || "Property"} · {p.listingType || "sale"}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Posted {formatAdminDate(p.createdAt)} at {formatAdminTime(p.createdAt)}
                          </p>
                        </button>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-700">
                        <p className="font-semibold text-slate-900">{p.location?.city || "-"}</p>
                        <p className="text-xs text-slate-500">{p.location?.area || "-"}</p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-700">
                        <p className="font-bold text-slate-900">{p.ownerId?.name || "Unknown"}</p>
                        <p className="text-xs text-slate-500">{p.ownerId?.email || "No email"}</p>
                        {p.ownerId?.phone ? <p className="text-xs font-bold text-orange-600">{p.ownerId.phone}</p> : null}
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{p.ownerType || p.ownerId?.role || "user"}</p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-700">
                        <p className="font-semibold text-slate-900 text-xs">{formatAdminDate(p.createdAt)}</p>
                        <p className="text-[11px] text-slate-500">{formatAdminTime(p.createdAt)}</p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wider whitespace-nowrap ${
                          p.status === "approved"
                            ? "bg-emerald-100 text-emerald-800"
                            : p.status === "pending"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-red-100 text-red-800"
                        }`}>
                          {p.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="flex flex-wrap justify-end gap-2">
                          <button onClick={() => openProperty(p)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-sm">
                            View
                          </button>
                          <button
                            onClick={() => navigate(`/edit-property/${p._id}`)}
                            className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-bold text-orange-700 hover:bg-orange-100 shadow-sm"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => onDeleteProperty(p._id, p.title)}
                            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 shadow-sm"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredPropertyListings.length === 0 && (
                    <tr>
                      <td colSpan="7" className="py-12 text-center text-slate-400 text-sm">
                        No properties found matching your search.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {activeTab === "leads" && (
          <section className="dashboard-shell flex min-h-0 flex-1 flex-col p-6">
            <div className="border-b border-slate-200 pb-5">
              <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Requests & Leads Queue</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Review inquiry leads, property requests, and unlock activity from one fixed admin queue.
                  </p>
                </div>
                <div className="dashboard-chip">
                  {leadQueueCount} new / active items
                </div>
              </div>

              {/* Filter Bar */}
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                <input
                  type="text"
                  placeholder="Search leads by customer name, email, phone, property title, or category..."
                  className="dashboard-control flex-1 text-sm"
                  value={leadSearch}
                  onChange={(e) => setLeadSearch(e.target.value)}
                />
                <select
                  className="dashboard-control w-full sm:w-44 text-sm"
                  value={leadStatusFilter}
                  onChange={(e) => setLeadStatusFilter(e.target.value)}
                >
                  <option value="all">All Status</option>
                  <option value="pending">Pending</option>
                  <option value="open">Open</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="matched">Matched</option>
                </select>
                {(leadSearch || leadStatusFilter !== "all") && (
                  <button
                    onClick={() => {
                      setLeadSearch("");
                      setLeadStatusFilter("all");
                    }}
                    className="px-2 py-1 text-xs font-bold text-slate-500 hover:text-slate-900"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="mt-4 grid gap-3 lg:grid-cols-3">
                {leadViews.map((view) => (
                  <button
                    key={view.id}
                    type="button"
                    onClick={() => setLeadView(view.id)}
                    className={`rounded-[1.35rem] border px-4 py-4 text-left transition ${
                      leadView === view.id
                        ? "border-slate-900 bg-[rgba(255,244,227,0.82)] shadow-[0_14px_28px_rgba(0,66,162,0.08)]"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{view.label}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {view.newCount > 0 ? `${view.newCount} new in queue` : "No new items right now"}
                        </p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${
                        leadView === view.id ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"
                      }`}>
                        {view.total}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{activeLeadView.label}</h3>
                  <p className="text-sm text-slate-500">
                    Showing {
                      leadView === "inquiries"
                        ? filteredLeads.length
                        : leadView === "requirements"
                          ? filteredCustomerRequests.length
                          : filteredLeadUnlocks.length
                    } matching item(s).
                  </p>
                </div>
              </div>

              <div className="min-h-0 space-y-3 overflow-y-auto pr-1">
                {leadView === "inquiries" &&
                  (filteredLeads.length ? (
                    filteredLeads.map((item) => (
                      <article key={item._id} className="dashboard-subpanel rounded-[1.25rem] px-4 py-3">
                        <div className="grid gap-3 lg:grid-cols-[1.2fr_0.95fr_0.95fr_0.7fr_auto] lg:items-center">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-slate-900">{item.propertyId?.title || "Property not available"}</p>
                            <p className="mt-1 truncate text-xs text-slate-500">
                              {item.propertyId?.location?.city || "-"}{item.propertyId?.location?.area ? `, ${item.propertyId.location.area}` : ""}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Customer</p>
                            <p className="truncate text-sm font-semibold text-slate-900">{item.userId?.name || item.contactInfo?.name || "N/A"}</p>
                            <p className="truncate text-xs text-slate-500">{item.userId?.email || item.contactInfo?.email || "No email"}</p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Posted By</p>
                            <p className="truncate text-sm font-semibold text-slate-900">{item.ownerId?.name || "N/A"}</p>
                            <p className="truncate text-xs text-slate-500">{item.ownerId?.email || "No email"}</p>
                            {item.ownerId?.phone ? <p className="truncate text-xs font-semibold text-orange-600">{item.ownerId.phone}</p> : null}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                              item.status === "approved"
                                ? "bg-green-100 text-green-700"
                                : item.status === "rejected"
                                  ? "bg-red-100 text-red-700"
                                  : "bg-amber-100 text-amber-700"
                            }`}>
                              {item.status === "pending" ? "Pending Admin Approval" : item.status}
                            </span>
                            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">{item.intentType}</span>
                          </div>
                          <div className="flex flex-wrap items-center justify-start gap-2 lg:justify-end">
                            {item.status === "pending" && (
                              <>
                                <button
                                  onClick={() => handleModerateLead(item._id, "approved")}
                                  className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition"
                                >
                                  Approve
                                </button>
                                <button
                                  onClick={() => handleModerateLead(item._id, "rejected")}
                                  className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 transition"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            <button onClick={() => openLeadModal("inquiries", item)} className="dashboard-secondary px-3 py-1.5 text-xs">
                              View
                            </button>
                          </div>
                        </div>
                      </article>
                    ))
                  ) : (
                    <div className="dashboard-empty px-6 py-10 text-center text-sm">No inquiry leads found matching search.</div>
                  ))}

                {leadView === "requirements" &&
                  (filteredCustomerRequests.length ? (
                    filteredCustomerRequests.map((item) => (
                      <article key={item._id} className="dashboard-subpanel rounded-[1.25rem] px-4 py-3">
                        <div className="grid gap-3 lg:grid-cols-[1fr_1fr_1.15fr_0.7fr_auto] lg:items-center">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-slate-900">{formatCustomerRequestLabel(item)}</p>
                            <p className="mt-1 truncate text-xs uppercase tracking-[0.12em] text-slate-400">
                              {(item.requestCategory || "property_buy").replaceAll("_", " ")}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Customer</p>
                            <p className="truncate text-sm font-semibold text-slate-900">{item.customerName}</p>
                            <p className="truncate text-xs text-slate-500">{item.contactDetails?.email || "No email"}</p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Budget / Location</p>
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {item.budgetMin || item.budgetMax ? `Rs. ${item.budgetMin || 0} - Rs. ${item.budgetMax || 0}` : "Budget not shared"}
                            </p>
                            <p className="truncate text-xs text-slate-500">{item.location?.city || "-"}{item.location?.area ? `, ${item.location.area}` : ""}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                              item.status === "closed"
                                ? "bg-green-100 text-green-700"
                                : item.status === "matched"
                                  ? "bg-sky-100 text-sky-700"
                                  : "bg-amber-100 text-amber-700"
                            }`}>
                              {item.status}
                            </span>
                            <span className="text-xs text-slate-500">{item.matchedAgents?.length || 0} matched</span>
                          </div>
                          <div className="flex items-center justify-start gap-2 lg:justify-end">
                            <button onClick={() => openLeadModal("requirements", item)} className="dashboard-secondary px-4 py-2 text-xs">
                              View
                            </button>
                          </div>
                        </div>
                      </article>
                    ))
                  ) : (
                    <div className="dashboard-empty px-6 py-10 text-center text-sm">No property requests found matching search.</div>
                  ))}

                {leadView === "unlocks" &&
                  (filteredLeadUnlocks.length ? (
                    filteredLeadUnlocks.map((item) => (
                      <article key={item._id} className="dashboard-subpanel rounded-[1.25rem] px-4 py-3">
                        <div className="grid gap-3 lg:grid-cols-[0.95fr_0.95fr_0.9fr_1.1fr_auto] lg:items-center">
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Agent</p>
                            <p className="truncate text-sm font-semibold text-slate-900">{item.agentId?.name || "N/A"}</p>
                            <p className="truncate text-xs text-slate-500">{item.agentId?.email || "No email"}</p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Customer</p>
                            <p className="truncate text-sm font-semibold text-slate-900">{item.customerId?.name || "N/A"}</p>
                            <p className="truncate text-xs text-slate-500">{item.customerId?.email || "No email"}</p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Amount</p>
                            <p className="text-sm font-semibold text-slate-900">Rs. {item.amount}</p>
                            <p className="truncate text-xs text-slate-500">{item.gateway || "gateway"}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                              item.status === "paid"
                                ? "bg-green-100 text-green-700"
                                : item.status === "failed"
                                  ? "bg-red-100 text-red-700"
                                  : "bg-amber-100 text-amber-700"
                            }`}>
                              {item.status}
                            </span>
                            <span className="truncate text-xs text-slate-500">
                              {item.customerRequestId?.propertyType || "Property"} - {item.customerRequestId?.location?.city || "-"}
                            </span>
                          </div>
                          <div className="flex items-center justify-start gap-2 lg:justify-end">
                            <button onClick={() => openLeadModal("unlocks", item)} className="dashboard-secondary px-4 py-2 text-xs">
                              View
                            </button>
                          </div>
                        </div>
                      </article>
                    ))
                  ) : (
                    <div className="dashboard-empty px-6 py-10 text-center text-sm">No lead unlock activity found matching search.</div>
                  ))}
              </div>
            </div>
          </section>
        )}

        {activeTab === "recycle-bin" && (
          <article className="dashboard-shell flex min-h-0 flex-1 flex-col p-6">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-5">
              <div>
                <div className="flex items-center gap-2">
                  <div className="rounded-xl bg-red-50 p-2 text-red-600 border border-red-100">
                    <TrashIcon className="h-5 w-5" />
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">Recycle Bin & Safe Recovery</h2>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Deleted accounts, listings, and leads are safely stored here. You can restore them instantly to active status or purge them permanently.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={loadRecycleBin}
                  disabled={recycleBinLoading}
                  className="dashboard-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold"
                  title="Reload recycle bin"
                >
                  <RefreshIcon className={`h-4 w-4 ${recycleBinLoading ? "animate-spin text-orange-600" : ""}`} />
                  Refresh
                </button>
                {recycleBinData.counts?.total > 0 && (
                  <button
                    type="button"
                    onClick={() => handleEmptyRecycleBin(recycleBinFilter)}
                    disabled={recycleActionLoading}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100 transition shadow-sm"
                  >
                    <TrashIcon className="h-4 w-4" />
                    Empty {recycleBinFilter === "all" ? "Bin" : `${recycleBinFilter}s`}
                  </button>
                )}
              </div>
            </div>

            {/* Filter Pills & Search */}
            <div className="my-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              {/* Type Tabs */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "all", label: "All Items", count: recycleBinData.counts?.total || 0 },
                  { id: "user", label: "Users", count: recycleBinData.counts?.users || 0 },
                  { id: "property", label: "Properties", count: recycleBinData.counts?.properties || 0 },
                  { id: "lead", label: "Inquiry Leads", count: recycleBinData.counts?.leads || 0 },
                  { id: "customer_request", label: "Property Requests", count: recycleBinData.counts?.requests || 0 },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRecycleBinFilter(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                      recycleBinFilter === tab.id
                        ? "bg-slate-900 text-white shadow-sm"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-extrabold ${
                        recycleBinFilter === tab.id
                          ? "bg-white/20 text-white"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                ))}
              </div>

              {/* Search Input */}
              <div className="w-full lg:w-72">
                <input
                  type="text"
                  value={recycleBinSearch}
                  onChange={(e) => setRecycleBinSearch(e.target.value)}
                  placeholder="Search deleted records..."
                  className="dashboard-control text-xs w-full"
                />
              </div>
            </div>

            {/* Items List */}
            <div className="min-h-0 flex-1 overflow-y-auto space-y-3 pr-1">
              {recycleBinLoading ? (
                <div className="py-16 text-center">
                  <Loader text="Loading Recycle Bin items..." />
                </div>
              ) : recycleBinData.items?.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 py-16 text-center">
                  <div className="rounded-full bg-slate-100 p-4 text-slate-400">
                    <TrashIcon className="h-8 w-8" />
                  </div>
                  <h3 className="mt-3 text-base font-bold text-slate-800">Recycle Bin is Empty</h3>
                  <p className="mt-1 text-xs text-slate-500 max-w-sm">
                    {recycleBinSearch
                      ? "No deleted records match your search criteria."
                      : "No deleted users, listings, or leads found. Deleted items will be held here safely."}
                  </p>
                </div>
              ) : (
                recycleBinData.items.map((item) => (
                  <div
                    key={`${item.itemType}-${item._id}`}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm hover:border-slate-300 transition-all sm:flex-row sm:items-center"
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <div
                        className={`mt-0.5 rounded-xl p-2.5 shrink-0 ${
                          item.itemType === "user"
                            ? "bg-blue-50 text-blue-600 border border-blue-100"
                            : item.itemType === "property"
                            ? "bg-emerald-50 text-emerald-600 border border-emerald-100"
                            : item.itemType === "lead"
                            ? "bg-amber-50 text-amber-600 border border-amber-100"
                            : "bg-purple-50 text-purple-600 border border-purple-100"
                        }`}
                      >
                        {item.itemType === "user" ? (
                          <UsersIcon className="h-5 w-5" />
                        ) : item.itemType === "property" ? (
                          <HomeModernIcon className="h-5 w-5" />
                        ) : item.itemType === "lead" ? (
                          <ChatBubbleLeftRightIcon className="h-5 w-5" />
                        ) : (
                          <TicketIcon className="h-5 w-5" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-sm text-slate-900 truncate">{item.title}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                              item.itemType === "user"
                                ? "bg-blue-100 text-blue-800"
                                : item.itemType === "property"
                                ? "bg-emerald-100 text-emerald-800"
                                : item.itemType === "lead"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-purple-100 text-purple-800"
                            }`}
                          >
                            {item.itemType.replace("_", " ")}
                          </span>
                          {item.badge && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 capitalize">
                              {item.badge}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-slate-600 truncate">{item.subtitle}</p>
                        {item.extra && <p className="text-[11px] text-slate-400">{item.extra}</p>}

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] text-slate-400">
                          <span className="inline-flex items-center gap-1 text-red-600 font-medium bg-red-50 px-2 py-0.5 rounded-md">
                            Reason: {item.deleteReason}
                          </span>
                          <span>Deleted by: <strong className="text-slate-600 font-semibold">{item.deletedBy}</strong></span>
                          <span>•</span>
                          <span>{formatAdminDateTime(item.deletedAt)} ({formatTimeAgo(item.deletedAt)})</span>
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => handleRestoreItem(item.itemType, item._id, item.title)}
                        disabled={recycleActionLoading}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition"
                      >
                        <ArrowPathIcon className="h-4 w-4" />
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePermanentDeleteItem(item.itemType, item._id, item.title)}
                        disabled={recycleActionLoading}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 hover:border-red-300 transition"
                      >
                        <TrashIcon className="h-4 w-4" />
                        Purge
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </article>
        )}

        {activeTab === "website-forms" && (
          <article className="dashboard-shell flex min-h-0 flex-1 flex-col p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-5">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">Website Form Details</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Visitor details captured from the first-visit welcome form after Terms, Cookies &amp; Cache consent.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="text"
                  value={visitorLeadSearch}
                  onChange={(e) => setVisitorLeadSearch(e.target.value)}
                  placeholder="Search name, phone, email, place..."
                  className="site-input h-10 w-60 text-xs"
                />
                <select
                  value={visitorLeadRoleFilter}
                  onChange={(e) => setVisitorLeadRoleFilter(e.target.value)}
                  className="site-input h-10 text-xs font-semibold"
                >
                  <option value="all">All Roles</option>
                  <option value="Buyers">Buyers</option>
                  <option value="Sellers">Sellers</option>
                  <option value="Rent & Lease">Rent &amp; Lease</option>
                  <option value="Tenants">Tenants</option>
                  <option value="JV/JD">JV/JD</option>
                  <option value="Agent">Agent</option>
                </select>
                <button type="button" onClick={loadVisitorLeads} className="dashboard-secondary h-10 px-3 text-xs font-bold">Refresh</button>
              </div>
            </div>

            <div className="mt-4 flex-1 overflow-auto">
              <table className="dashboard-table w-full text-left text-sm">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Phone</th>
                    <th>Email</th>
                    <th>Place</th>
                    <th>I Am A</th>
                    <th>Consent</th>
                    <th>Submitted</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visitorLeads
                    .filter((item) => {
                      if (visitorLeadRoleFilter !== "all" && item.roleInterest !== visitorLeadRoleFilter) {
                        return false;
                      }
                      if (visitorLeadSearch.trim()) {
                        const q = visitorLeadSearch.trim().toLowerCase();
                        return [item.name, item.phone, item.email, item.place]
                          .filter(Boolean)
                          .some((field) => String(field).toLowerCase().includes(q));
                      }
                      return true;
                    })
                    .map((item) => (
                      <tr key={item._id}>
                        <td className="font-bold text-slate-900">{item.name}</td>
                        <td className="font-semibold text-navy">{item.phone}</td>
                        <td>{item.email || "—"}</td>
                        <td>{item.place}</td>
                        <td>
                          <span className="inline-flex rounded-full bg-orange/10 px-2.5 py-0.5 text-xs font-bold text-orange">
                            {item.roleInterest}
                          </span>
                        </td>
                        <td>
                          <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                            T&amp;C • Cookies • Cache
                          </span>
                        </td>
                        <td className="text-xs text-slate-500">
                          {item.createdAt ? new Date(item.createdAt).toLocaleString("en-IN") : "—"}
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              const prev = visitorLeads;
                              setVisitorLeads((curr) => curr.filter((x) => x._id !== item._id));
                              try {
                                await deleteAdminVisitorLead(token, item._id);
                                toast.success("Visitor submission deleted");
                              } catch (err) {
                                setVisitorLeads(prev);
                                toast.error(err.response?.data?.message || "Failed to delete submission");
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100 transition"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  {visitorLeads.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                        No website visitor form submissions yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </article>
        )}

        {activeTab === "activity-log" && (
          <article className="dashboard-shell flex min-h-0 flex-1 flex-col p-6">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-5">
              <div>
                <div className="flex items-center gap-2">
                  <div className="rounded-xl bg-slate-900 p-2 text-orange-400">
                    <ActivityIcon className="h-5 w-5" />
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">Live Activity Tracker & Audit Stream</h2>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800 tracking-wide">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 animate-pulse" />
                    LIVE
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Chronological audit trail of all platform updates, role modifications, property moderation, and deletion/restoration actions.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activityAutoRefresh}
                    onChange={(e) => setActivityAutoRefresh(e.target.checked)}
                    className="rounded text-slate-900 focus:ring-slate-900 h-4 w-4"
                  />
                  Auto-refresh (15s)
                </label>
                <button
                  type="button"
                  onClick={loadActivityLogs}
                  disabled={activityLogsLoading}
                  className="dashboard-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold"
                >
                  <RefreshIcon className={`h-4 w-4 ${activityLogsLoading ? "animate-spin" : ""}`} />
                  Refresh
                </button>
              </div>
            </div>

            {/* Filter bar */}
            <div className="my-4 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">Entity Type</label>
                <select
                  value={activityEntityFilter}
                  onChange={(e) => setActivityEntityFilter(e.target.value)}
                  className="dashboard-control text-xs"
                >
                  <option value="all">All Entities</option>
                  <option value="user">Users</option>
                  <option value="property">Properties</option>
                  <option value="lead">Leads & Inquiries</option>
                  <option value="customer_request">Customer Requests</option>
                  <option value="recycle_bin">Recycle Bin</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">Action Type</label>
                <select
                  value={activityActionFilter}
                  onChange={(e) => setActivityActionFilter(e.target.value)}
                  className="dashboard-control text-xs"
                >
                  <option value="all">All Actions</option>
                  <option value="USER_ROLE_CHANGED">User Role Changed</option>
                  <option value="USER_STATUS_CHANGED">User Status Changed</option>
                  <option value="USER_DELETED_SOFT">User Moved to Bin</option>
                  <option value="USER_RESTORED">User Restored</option>
                  <option value="USER_PURGED_PERMANENT">User Permanently Purged</option>
                  <option value="PROPERTY_MODERATED">Property Moderated / Approved</option>
                  <option value="PROPERTY_DELETED_SOFT">Property Moved to Bin</option>
                  <option value="PROPERTY_RESTORED">Property Restored</option>
                  <option value="RECYCLE_BIN_EMPTIED">Recycle Bin Emptied</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">Search Logs</label>
                <input
                  type="text"
                  value={activitySearch}
                  onChange={(e) => setActivitySearch(e.target.value)}
                  placeholder="Search by name, summary..."
                  className="dashboard-control text-xs"
                />
              </div>
            </div>

            {/* Log Stream */}
            <div className="min-h-0 flex-1 overflow-y-auto space-y-2.5 pr-1">
              {activityLogsLoading && activityLogs.length === 0 ? (
                <div className="py-16 text-center">
                  <Loader text="Streaming activity events..." />
                </div>
              ) : activityLogs.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 py-16 text-center">
                  <div className="rounded-full bg-slate-100 p-4 text-slate-400">
                    <ActivityIcon className="h-8 w-8" />
                  </div>
                  <h3 className="mt-3 text-base font-bold text-slate-800">No Activity Recorded Yet</h3>
                  <p className="mt-1 text-xs text-slate-500 max-w-sm">
                    Activity events will be tracked and displayed here in real time as operations occur on the platform.
                  </p>
                </div>
              ) : (
                activityLogs.map((log) => {
                  const isRestore = log.action?.includes("RESTORE");
                  const isDeleteSoft = log.action?.includes("DELETED_SOFT");
                  const isPurge = log.action?.includes("PURGED") || log.action?.includes("EMPTIED");
                  const isApprove = log.action?.includes("MODERATED") || log.action?.includes("APPROVED");
                  const isRoleOrStatus = log.action?.includes("ROLE") || log.action?.includes("STATUS");

                  return (
                    <div
                      key={log._id}
                      className="flex flex-col gap-2 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm hover:border-slate-300 transition-all sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div
                          className={`mt-0.5 rounded-xl p-2 shrink-0 ${
                            isRestore
                              ? "bg-emerald-50 text-emerald-600 border border-emerald-100"
                              : isDeleteSoft
                              ? "bg-amber-50 text-amber-600 border border-amber-100"
                              : isPurge
                              ? "bg-red-50 text-red-600 border border-red-100"
                              : isApprove
                              ? "bg-teal-50 text-teal-600 border border-teal-100"
                              : isRoleOrStatus
                              ? "bg-indigo-50 text-indigo-600 border border-indigo-100"
                              : "bg-slate-100 text-slate-700 border border-slate-200"
                          }`}
                        >
                          {isRestore ? (
                            <ArrowPathIcon className="h-4 w-4" />
                          ) : isDeleteSoft || isPurge ? (
                            <TrashIcon className="h-4 w-4" />
                          ) : isApprove ? (
                            <CheckCircleIcon className="h-4 w-4" />
                          ) : (
                            <UsersIcon className="h-4 w-4" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-xs text-slate-900 leading-snug">{log.summary}</span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                            <span className="font-semibold text-slate-700">By: {log.performedBy?.name || "Admin"}</span>
                            <span>•</span>
                            <span className="font-mono text-[10px] text-slate-400 uppercase">{log.action}</span>
                            <span>•</span>
                            <span>{formatAdminDateTime(log.createdAt)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 self-start sm:self-center">
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 whitespace-nowrap">
                          {formatTimeAgo(log.createdAt)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </article>
        )}
    </DashboardSidebar>

      {/* View User Modal Overlay */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 transition-opacity sm:items-center sm:p-4">
          <div className="modal-panel-white dashboard-modal flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[2rem] sm:max-h-[calc(100dvh-2rem)] sm:rounded-[2rem]" style={{ background: "#ffffff" }}>
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-5">
              <h3 className="dashboard-display text-2xl font-semibold">User Details</h3>
              <button onClick={() => setSelectedUser(null)} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-900">
                <XMarkIcon className="h-6 w-6" />
              </button>
            </div>
            <div className="space-y-5 overflow-y-auto p-5 sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-xl font-extrabold">{selectedUser.name}</p>
                  <p className="text-sm text-ink/70">{selectedUser.email}</p>
                  <p className="text-sm text-ink/70">{selectedUser.phone || "No phone provided"}</p>
                  <p className="text-sm text-ink/70">{selectedUser.address || "No address provided"}</p>
                  <p className="mt-1 text-xs font-bold uppercase tracking-[0.16em] text-slate-600">Current Role: {selectedUser.role}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    <span className="font-semibold text-slate-700">Joined:</span> {formatAdminDateTime(selectedUser.createdAt)}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${selectedUser.status === "deactivated" ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>
                  {selectedUser.status || "active"}
                </span>
              </div>

              {/* Admin Quick Role Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-100/90 p-3.5 border border-slate-200/80">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-700">Change User Role:</span>
                  <select
                    value={selectedUser.role || "buyer"}
                    onChange={(e) => onUpdateUserRole(selectedUser, e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-800 shadow-sm focus:outline-none capitalize cursor-pointer"
                  >
                    <option value="buyer">Buyer</option>
                    <option value="seller">Seller / Owner</option>
                    <option value="agent">Agent / Media</option>
                    <option value="broker">Broker / Developer</option>
                    <option value="builder">Builder</option>
                    <option value="customer">Customer</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 text-sm sm:grid-cols-2">
                <div className="dashboard-subpanel p-3">
                  <p className="mb-1 text-xs text-ink/60">Active Plan</p>
                  <p className="font-semibold">{selectedUser.activePlanName || "Free Plan"}</p>
                  <p className="mt-0.5 text-[10px] text-ink/60">{selectedUser.activePlan?.expiresAt ? `Valid till ${new Date(selectedUser.activePlan.expiresAt).toLocaleDateString("en-IN")}` : "No expiry"}</p>
                </div>
                <div className="dashboard-subpanel p-3">
                  <p className="mb-1 text-xs text-ink/60">Properties (Total: {selectedUser.propertyStats?.total || 0})</p>
                  <p className="text-xs font-semibold text-slate-900">Live: {selectedUser.propertyStats?.approved || 0}</p>
                  <p className="mt-0.5 text-xs font-semibold text-amber-600">Pending/Other: {selectedUser.propertyStats?.pending || 0}</p>
                </div>
              </div>

              {["agent", "broker"].includes(selectedUser.role) && (
                <div className="dashboard-subpanel p-3 text-sm">
                  <p className="mb-1 text-xs text-ink/60">Agent Lead Pipeline</p>
                  <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
                    <p>Total Matches Sent: <span className="font-bold">{selectedUser.customerLeadStats?.got || 0}</span></p>
                    <p>Total Leads Unlocked: <span className="font-bold text-slate-900">{selectedUser.customerLeadStats?.bought || 0}</span></p>
                  </div>
                </div>
              )}

              <div className="dashboard-subpanel p-3 text-sm">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs text-ink/60">Admin Notes (Private)</p>
                  {!editingNotes ? (
                    <button onClick={() => setEditingNotes(true)} className="text-[10px] font-bold text-slate-700 hover:underline">Edit</button>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => { setEditingNotes(false); setTempNotes(selectedUser.adminNotes || ""); }} className="text-[10px] font-bold text-ink/60 hover:underline">Cancel</button>
                      <button onClick={onSaveNotes} className="text-[10px] font-bold text-slate-700 hover:underline">Save</button>
                    </div>
                  )}
                </div>
                {!editingNotes ? (
                  <p className="whitespace-pre-wrap text-sm text-ink">{selectedUser.adminNotes || <span className="italic text-ink/40">No notes added.</span>}</p>
                ) : (
                  <textarea
                    className="dashboard-control min-h-[110px]"
                    rows={3}
                    value={tempNotes}
                    onChange={(e) => setTempNotes(e.target.value)}
                    placeholder=" "
                  />
                )}
              </div>

              <div className="mt-4">
                <p className="mb-2 text-xs font-bold uppercase tracking-tight text-ink/60">Properties Posted by {selectedUser.name}</p>
                {userProperties.length > 0 ? (
                  <div className="thin-scrollbar max-h-48 space-y-2 overflow-y-auto pr-1">
                    {userProperties.map((p) => (
                      <div key={p._id} className="dashboard-subpanel flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="max-w-[180px] truncate text-xs font-bold">{p.title}</p>
                          <p className="text-[10px] text-ink/50">Rs. {Number(p.price || 0).toLocaleString("en-IN")}</p>
                          <p className="text-[10px] text-ink/60">{p.location?.city || "Hosur"} - {p.status} · Posted {formatAdminDate(p.createdAt)}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button onClick={() => { setSelectedUser(null); openProperty(p); }} className="dashboard-secondary px-2 py-1 text-[10px]">
                            View Property
                          </button>
                          <button onClick={() => { setSelectedUser(null); navigate(`/edit-property/${p._id}`); }} className="rounded-md border border-orange-200 bg-orange-50 px-2 py-1 text-[10px] font-bold text-orange-700 hover:bg-orange-100">
                            Edit
                          </button>
                          <button onClick={() => onDeleteProperty(p._id, p.title)} className="rounded-md bg-red-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-red-700">
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-2 text-xs italic text-ink/50">This user hasn&apos;t posted any properties yet.</p>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-4 border-t border-slate-200 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex-1 text-xs text-ink/60">
                {selectedUser.status === "deactivated"
                  ? "User is currently restricted from logging in and accessing the platform."
                  : "If this user is cheating or misbehaving, you can deactivate their account."}
              </p>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => { setSelectedUser(null); openEmailModal(selectedUser._id); }} className="dashboard-secondary px-4 py-2 text-sm">
                  Send Email
                </button>
                <button
                  onClick={() => onToggleUserStatus(selectedUser)}
                  className={`rounded-lg px-4 py-2 text-sm font-bold shadow transition ${selectedUser.status === "deactivated" ? "bg-slate-900 text-white hover:opacity-90" : "bg-red-600 text-white hover:bg-red-700"}`}
                >
                  {selectedUser.status === "deactivated" ? "Reactivate User" : "Deactivate User"}
                </button>
                <button
                  onClick={() => onDeleteUser(selectedUser)}
                  className="rounded-lg bg-red-800 px-4 py-2 text-sm font-bold text-white shadow transition hover:bg-red-900"
                >
                  Delete User
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedLeadItem && (
        <div className="fixed inset-0 z-[55] flex items-end justify-center bg-slate-950/50 p-0 transition-opacity sm:items-center sm:p-4">
          <div className="modal-panel-white dashboard-modal flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[2rem] sm:max-h-[calc(100dvh-2rem)] sm:rounded-[2rem]" style={{ background: "#ffffff" }}>
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-5">
              <div>
                <h3 className="dashboard-display text-2xl font-semibold">
                  {selectedLeadItem.type === "inquiries"
                    ? "Inquiry Lead Details"
                    : selectedLeadItem.type === "requirements"
                      ? "Property Request Details"
                      : "Lead Unlock Details"}
                </h3>
                <p className="mt-1 text-sm text-slate-500">Full record view for admin review.</p>
              </div>
              <button onClick={() => setSelectedLeadItem(null)} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-900">
                <XMarkIcon className="h-6 w-6" />
              </button>
            </div>

            <div className="space-y-5 overflow-y-auto p-5 sm:p-6">
              {selectedLeadItem.type === "inquiries" && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                      selectedLeadItem.item.status === "approved"
                        ? "bg-green-100 text-green-700"
                        : selectedLeadItem.item.status === "rejected"
                          ? "bg-red-100 text-red-700"
                          : "bg-amber-100 text-amber-700"
                    }`}>
                      {selectedLeadItem.item.status}
                    </span>
                    <span className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                      {selectedLeadItem.item.intentType}
                    </span>
                    <span className="text-xs text-slate-500">{formatAdminDate(selectedLeadItem.item.createdAt)}</span>
                  </div>

                  <div className="dashboard-subpanel p-4">
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Property</p>
                    <p className="mt-2 text-lg font-bold text-slate-900">{selectedLeadItem.item.propertyId?.title || "Property not available"}</p>
                    <p className="mt-1 text-sm text-slate-500">
                      {selectedLeadItem.item.propertyId?.location?.city || "-"}
                      {selectedLeadItem.item.propertyId?.location?.area ? `, ${selectedLeadItem.item.propertyId.location.area}` : ""}
                    </p>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="dashboard-subpanel p-4">
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Customer</p>
                      <p className="mt-2 font-semibold text-slate-900">{selectedLeadItem.item.userId?.name || selectedLeadItem.item.contactInfo?.name || "N/A"}</p>
                      <p className="text-sm text-slate-600">{selectedLeadItem.item.userId?.email || selectedLeadItem.item.contactInfo?.email || "No email"}</p>
                      <p className="text-sm text-slate-600">{selectedLeadItem.item.userId?.phone || selectedLeadItem.item.contactInfo?.phone || "No phone"}</p>
                    </div>
                    <div className="dashboard-subpanel p-4">
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Posted By</p>
                      <p className="mt-2 font-semibold text-slate-900">{selectedLeadItem.item.ownerId?.name || "N/A"}</p>
                      <p className="text-sm text-slate-600">{selectedLeadItem.item.ownerId?.email || "No email"}</p>
                      <p className="text-sm text-slate-600">{selectedLeadItem.item.ownerId?.phone || "No phone"}</p>
                    </div>
                  </div>

                  <div className="dashboard-subpanel p-4">
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Message</p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                      {selectedLeadItem.item.contactInfo?.message || "No message shared."}
                    </p>
                  </div>
                </>
              )}

              {selectedLeadItem.type === "requirements" && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                      selectedLeadItem.item.status === "closed"
                        ? "bg-green-100 text-green-700"
                        : selectedLeadItem.item.status === "matched"
                          ? "bg-sky-100 text-sky-700"
                          : "bg-amber-100 text-amber-700"
                    }`}>
                      {selectedLeadItem.item.status}
                    </span>
                    <span className="text-xs text-slate-500">{formatAdminDate(selectedLeadItem.item.createdAt)}</span>
                  </div>

                  <div className="dashboard-subpanel p-4">
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Requirement</p>
                    <p className="mt-2 text-lg font-bold text-slate-900">{formatCustomerRequestLabel(selectedLeadItem.item)}</p>
                    <p className="mt-1 text-sm uppercase tracking-[0.12em] text-slate-400">
                      {(selectedLeadItem.item.requestCategory || "property_buy").replaceAll("_", " ")}
                    </p>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="dashboard-subpanel p-4">
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Customer</p>
                      <p className="mt-2 font-semibold text-slate-900">{selectedLeadItem.item.customerName}</p>
                      <p className="text-sm text-slate-600">{selectedLeadItem.item.contactDetails?.email || "No email"}</p>
                      <p className="text-sm text-slate-600">{selectedLeadItem.item.contactDetails?.phone || "No phone"}</p>
                    </div>
                    <div className="dashboard-subpanel p-4">
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Budget / Location</p>
                      <p className="mt-2 font-semibold text-slate-900">
                        {selectedLeadItem.item.budgetMin || selectedLeadItem.item.budgetMax
                          ? `Rs. ${selectedLeadItem.item.budgetMin || 0} - Rs. ${selectedLeadItem.item.budgetMax || 0}`
                          : "Budget not shared"}
                      </p>
                      <p className="text-sm text-slate-600">
                        {selectedLeadItem.item.location?.city || "-"}
                        {selectedLeadItem.item.location?.area ? `, ${selectedLeadItem.item.location.area}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="dashboard-subpanel p-4">
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Additional Requirements</p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                      {selectedLeadItem.item.additionalRequirements || "No additional notes provided."}
                    </p>
                    <p className="mt-3 text-xs text-slate-500">{selectedLeadItem.item.matchedAgents?.length || 0} matched agents</p>
                  </div>
                </>
              )}

              {selectedLeadItem.type === "unlocks" && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                      selectedLeadItem.item.status === "paid"
                        ? "bg-green-100 text-green-700"
                        : selectedLeadItem.item.status === "failed"
                          ? "bg-red-100 text-red-700"
                          : "bg-amber-100 text-amber-700"
                    }`}>
                      {selectedLeadItem.item.status}
                    </span>
                    <span className="text-xs text-slate-500">{formatAdminDate(selectedLeadItem.item.createdAt)}</span>
                  </div>

                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="dashboard-subpanel p-4">
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Agent</p>
                      <p className="mt-2 font-semibold text-slate-900">{selectedLeadItem.item.agentId?.name || "N/A"}</p>
                      <p className="text-sm text-slate-600">{selectedLeadItem.item.agentId?.email || "No email"}</p>
                    </div>
                    <div className="dashboard-subpanel p-4">
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Customer</p>
                      <p className="mt-2 font-semibold text-slate-900">{selectedLeadItem.item.customerId?.name || "N/A"}</p>
                      <p className="text-sm text-slate-600">{selectedLeadItem.item.customerId?.email || "No email"}</p>
                    </div>
                    <div className="dashboard-subpanel p-4">
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Payment</p>
                      <p className="mt-2 font-semibold text-slate-900">Rs. {selectedLeadItem.item.amount}</p>
                      <p className="text-sm text-slate-600">{selectedLeadItem.item.gateway || "gateway"}</p>
                    </div>
                  </div>

                  <div className="dashboard-subpanel p-4">
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Linked Request</p>
                    <p className="mt-2 text-sm text-slate-600">
                      {selectedLeadItem.item.customerRequestId?.propertyType || "Property"} in {selectedLeadItem.item.customerRequestId?.location?.city || "-"}
                      {selectedLeadItem.item.customerRequestId?.location?.area ? `, ${selectedLeadItem.item.customerRequestId.location.area}` : ""}
                    </p>
                    <p className="mt-2 text-sm text-slate-600">
                      {selectedLeadItem.item.customerRequestId?.budgetMin || selectedLeadItem.item.customerRequestId?.budgetMax
                        ? `Rs. ${selectedLeadItem.item.customerRequestId?.budgetMin || 0} - Rs. ${selectedLeadItem.item.customerRequestId?.budgetMax || 0}`
                        : "Budget not shared"}
                    </p>
                  </div>
                </>
              )}
            </div>

            <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-500">Use this popup to review full details without leaving the admin queue.</p>
              <div className="flex flex-wrap gap-2">
                {selectedLeadItem.type === "inquiries" && selectedLeadItem.item.status === "pending" && (
                  <>
                    <button
                      onClick={() => handleModerateLead(selectedLeadItem.item._id, "approved")}
                      className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 transition"
                    >
                      Approve Contact Request
                    </button>
                    <button
                      onClick={() => handleModerateLead(selectedLeadItem.item._id, "rejected")}
                      className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 transition"
                    >
                      Reject Request
                    </button>
                  </>
                )}
                {selectedLeadItem.type === "inquiries" && selectedLeadItem.item.propertyId ? (
                  <button
                    onClick={() => {
                      setSelectedLeadItem(null);
                      openProperty(selectedLeadItem.item.propertyId);
                    }}
                    className="dashboard-secondary px-4 py-2 text-sm"
                  >
                    Open Property
                  </button>
                ) : null}
                <button
                  onClick={() => onDeleteLeadItem(selectedLeadItem.type, selectedLeadItem.item)}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 transition"
                >
                  Delete Item
                </button>
                <button onClick={() => setSelectedLeadItem(null)} className="dashboard-primary px-4 py-2 text-sm">
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Email Modal */}
      {emailModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4">
          <div className="modal-panel-white dashboard-modal flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[2rem] sm:max-h-[calc(100dvh-2rem)] sm:rounded-[2rem]" style={{ background: "#ffffff" }}>
            <div className="flex items-center justify-between border-b border-slate-200/80 px-6 pb-4 pt-6">
              <h2 className="dashboard-display text-2xl font-semibold">{emailTarget === "all" ? "Broadcast Email to All" : "Send Email to User"}</h2>
              <button onClick={() => setEmailModalOpen(false)} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-900">
                <XMarkIcon className="h-6 w-6" />
              </button>
            </div>
            <form onSubmit={onSendEmail} className="mt-6 flex flex-col gap-4 overflow-y-auto p-6">
              <div>
                <label className="mb-1 block text-sm font-bold text-ink">Subject</label>
                <input
                  type="text"
                  required
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="dashboard-control"
                  placeholder=" "
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-bold text-ink">Message</label>
                <textarea
                  required
                  rows={6}
                  value={emailMessage}
                  onChange={(e) => setEmailMessage(e.target.value)}
                  className="dashboard-control min-h-[170px]"
                  placeholder=" "
                />
              </div>
              <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => setEmailModalOpen(false)} className="dashboard-secondary px-4 py-2 text-sm">
                  Cancel
                </button>
                <button type="submit" disabled={sendingEmail} className="dashboard-primary px-6 py-2 text-sm disabled:opacity-70">
                  {sendingEmail ? "Sending..." : "Send Email"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Approve Payment Modal Overlay */}
      {showApproveModal && moderatingPaymentRequest && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4">
          <div className="modal-panel-white dashboard-modal flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[2rem] sm:max-h-[calc(100dvh-2rem)] sm:rounded-[2rem]" style={{ background: "#ffffff" }}>
            <div className="flex items-center justify-between border-b border-slate-200/80 px-6 pb-4 pt-6">
              <h2 className="dashboard-display text-xl font-bold text-slate-900">Approve Payment Request</h2>
              <button onClick={() => { setShowApproveModal(false); setModeratingPaymentRequest(null); }} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-900">
                <XMarkIcon className="h-6 w-6" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 space-y-2">
                <p className="text-xs text-slate-500">USER: <span className="font-bold text-slate-900">{moderatingPaymentRequest.name}</span> ({moderatingPaymentRequest.email})</p>
                <p className="text-xs text-slate-500">REQUESTED PLAN: <span className="font-bold text-slate-900">{moderatingPaymentRequest.selectedPlan}</span></p>
                <p className="text-xs text-slate-500">AMOUNT PAID: <span className="font-bold text-slate-900">Rs. {moderatingPaymentRequest.amountPaid}</span></p>
                <p className="text-xs text-slate-500">TRANSACTION ID: <span className="font-bold text-slate-900">{moderatingPaymentRequest.transactionId}</span></p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700 uppercase tracking-wide">Approved Plan <span className="text-red-500">*</span></label>
                <select
                  value={approvedPlan}
                  onChange={(e) => setApprovedPlan(e.target.value)}
                  className="dashboard-control"
                >
                  <option value="Starter">Starter (Seller/Listing)</option>
                  <option value="Premium">Premium (Seller/Listing)</option>
                  <option value="Elite">Elite (Seller/Listing)</option>
                  <option value="Pro Starter">Pro Starter (Agent Leads)</option>
                  <option value="Pro Plus">Pro Plus (Agent Leads)</option>
                  <option value="Pro Premium">Pro Premium (Agent Leads)</option>
                  <option value="DB Pack 1: Exclusive">DB Pack 1: Exclusive (Database Contacts)</option>
                  <option value="DB Pack 2: Volume">DB Pack 2: Volume (Database Contacts)</option>
                </select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700 uppercase tracking-wide">Duration (Days)</label>
                  <input
                    type="number"
                    min="1"
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    className="dashboard-control"
                    placeholder="Plan default duration"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700 uppercase tracking-wide">Custom Expiry Date</label>
                  <input
                    type="date"
                    value={customExpiryDate}
                    onChange={(e) => setCustomExpiryDate(e.target.value)}
                    className="dashboard-control"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700 uppercase tracking-wide">Admin Notes</label>
                <textarea
                  rows={3}
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  className="dashboard-control min-h-[90px] resize-none"
                  placeholder="Enter remarks or approval notes"
                />
              </div>

              <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => { setShowApproveModal(false); setModeratingPaymentRequest(null); }}
                  className="dashboard-secondary px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleApprovePayment(moderatingPaymentRequest._id)}
                  className="rounded-lg bg-emerald-600 px-6 py-2 text-sm font-bold text-white hover:bg-emerald-700 transition shadow"
                >
                  Confirm Approval
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reject Payment Modal Overlay */}
      {showRejectModal && moderatingPaymentRequest && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4">
          <div className="modal-panel-white dashboard-modal flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[2rem] sm:max-h-[calc(100dvh-2rem)] sm:rounded-[2rem]" style={{ background: "#ffffff" }}>
            <div className="flex items-center justify-between border-b border-slate-200/80 px-6 pb-4 pt-6">
              <h2 className="dashboard-display text-xl font-bold text-slate-900">Reject Payment Request</h2>
              <button onClick={() => { setShowRejectModal(false); setModeratingPaymentRequest(null); }} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-900">
                <XMarkIcon className="h-6 w-6" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 space-y-2">
                <p className="text-xs text-slate-500">USER: <span className="font-bold text-slate-900">{moderatingPaymentRequest.name}</span></p>
                <p className="text-xs text-slate-500">PLAN: <span className="font-bold text-slate-900">{moderatingPaymentRequest.selectedPlan}</span></p>
                <p className="text-xs text-slate-500">AMOUNT PAID: <span className="font-bold text-slate-900">Rs. {moderatingPaymentRequest.amountPaid}</span></p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700 uppercase tracking-wide">Rejection Reason <span className="text-red-500">*</span></label>
                <textarea
                  required
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="dashboard-control min-h-[90px] resize-none"
                  placeholder="Reason for rejecting this request"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700 uppercase tracking-wide">Admin Notes</label>
                <textarea
                  rows={3}
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  className="dashboard-control min-h-[90px] resize-none"
                  placeholder="Private admin notes or remarks"
                />
              </div>

              <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => { setShowRejectModal(false); setModeratingPaymentRequest(null); }}
                  className="dashboard-secondary px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleRejectPayment(moderatingPaymentRequest._id)}
                  className="rounded-lg bg-red-600 px-6 py-2 text-sm font-bold text-white hover:bg-red-700 transition shadow"
                >
                  Confirm Rejection
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>

  );
};

export default AdminDashboardPage;
