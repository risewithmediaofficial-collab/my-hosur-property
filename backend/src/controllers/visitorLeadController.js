const VisitorLead = require("../models/VisitorLead");
const buildPagination = require("../utils/paginate");

const VALID_ROLES = ["Buyers", "Sellers", "Rent & Lease", "Tenants", "JV/JD", "Agent"];

const normalizePhone = (raw) => {
  const digits = String(raw || "").trim().replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  return digits;
};

const submitVisitorLead = async (req, res) => {
  try {
    const {
      name,
      phone,
      email,
      place,
      roleInterest,
      termsAccepted,
      cookiesAccepted,
      cacheAccepted,
      sourcePage,
    } = req.body || {};

    if (!termsAccepted || !cookiesAccepted || !cacheAccepted) {
      return res.status(400).json({
        success: false,
        code: "CONSENT_REQUIRED",
        message: "Please accept Terms & Conditions, Cookies, and Cache preferences to continue.",
      });
    }

    if (!name || !String(name).trim()) {
      return res.status(400).json({
        success: false,
        code: "NAME_REQUIRED",
        message: "Please enter your full name.",
      });
    }

    const normalizedPhone = normalizePhone(phone);
    if (!normalizedPhone || normalizedPhone.length < 10 || normalizedPhone.length > 15) {
      return res.status(422).json({
        success: false,
        code: "INVALID_PHONE",
        message: "Please enter a valid 10-digit mobile number.",
      });
    }

    const cleanEmail = email ? String(email).trim().toLowerCase() : "";
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(422).json({
        success: false,
        code: "INVALID_EMAIL",
        message: "Please enter a valid email address or leave it blank.",
      });
    }

    if (!place || !String(place).trim()) {
      return res.status(400).json({
        success: false,
        code: "PLACE_REQUIRED",
        message: "Please enter your place or locality (e.g. Hosur).",
      });
    }

    if (!VALID_ROLES.includes(roleInterest)) {
      return res.status(422).json({
        success: false,
        code: "INVALID_ROLE_SELECTION",
        message: "Please select whether you are a Buyer, Seller, Rent & Lease, Tenant, JV/JD, or Agent.",
      });
    }

    const item = await VisitorLead.create({
      name: String(name).trim(),
      phone: normalizedPhone,
      email: cleanEmail,
      place: String(place).trim(),
      roleInterest,
      termsAccepted: Boolean(termsAccepted),
      cookiesAccepted: Boolean(cookiesAccepted),
      cacheAccepted: Boolean(cacheAccepted),
      consentAcceptedAt: new Date(),
      sourcePage: sourcePage ? String(sourcePage).slice(0, 200) : "/",
    });

    return res.status(201).json({
      success: true,
      code: "VISITOR_LEAD_SAVED",
      message: "Thank you! Your details have been saved.",
      item,
    });
  } catch (error) {
    console.error("[visitor-lead] submit error:", error);
    return res.status(500).json({
      success: false,
      code: "VISITOR_LEAD_SAVE_FAILED",
      message: "Unable to save your details right now. Please try again in a moment.",
    });
  }
};

const getVisitorLeads = async (req, res) => {
  try {
    const { page, limit, skip } = buildPagination(req.query.page, req.query.limit, 200);
    const query = {};

    if (req.query.role && VALID_ROLES.includes(req.query.role)) {
      query.roleInterest = req.query.role;
    }

    if (req.query.search && String(req.query.search).trim()) {
      const rx = new RegExp(String(req.query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ name: rx }, { phone: rx }, { email: rx }, { place: rx }];
    }

    const [total, items] = await Promise.all([
      VisitorLead.countDocuments(query),
      VisitorLead.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ]);

    return res.json({
      success: true,
      items,
      pagination: {
        total,
        page,
        limit,
        pages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("[visitor-lead] list error:", error);
    return res.status(500).json({
      success: false,
      code: "VISITOR_LEADS_FETCH_FAILED",
      message: "Unable to load website form submissions.",
    });
  }
};

const deleteVisitorLead = async (req, res) => {
  try {
    const deleted = await VisitorLead.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({
        success: false,
        code: "VISITOR_LEAD_NOT_FOUND",
        message: "Submission record not found.",
      });
    }
    return res.json({
      success: true,
      code: "VISITOR_LEAD_DELETED",
      message: "Submission deleted successfully.",
    });
  } catch (error) {
    console.error("[visitor-lead] delete error:", error);
    return res.status(500).json({
      success: false,
      code: "VISITOR_LEAD_DELETE_FAILED",
      message: "Failed to delete submission.",
    });
  }
};

module.exports = {
  submitVisitorLead,
  getVisitorLeads,
  deleteVisitorLead,
};
