const mongoose = require("mongoose");
const User = require("../models/User");
const Property = require("../models/Property");
const Lead = require("../models/Lead");
const Payment = require("../models/Payment");
const Plan = require("../models/Plan");
const CustomerRequest = require("../models/CustomerRequest");
const LeadUnlock = require("../models/LeadUnlock");
const Notification = require("../models/Notification");
const SystemSetting = require("../models/SystemSetting");
const cache = require("../utils/memoryCache");
const RoleChangeRequest = require("../models/RoleChangeRequest");
const buildPagination = require("../utils/paginate");
const sendEmail = require("../utils/sendEmail");
const { sendBulkEmail } = require("../utils/sendEmail");
const generateHtmlEmail = require("../utils/emailFormatter");
const { logActivity } = require("../services/activityLogger");

const getDateDaysAgo = (days = 0) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - days);
  return d;
};

const sumAmount = (items = []) => items.reduce((acc, item) => acc + (Number(item.amount) || 0), 0);

const getMetrics = async (req, res) => {
  const sevenDaysAgo = getDateDaysAgo(7);
  const today = getDateDaysAgo(0);

  const [
    users,
    properties,
    pendingProperties,
    leads,
    payments,
    activePlans,
    failedPayments,
    todayLeads,
    weekLeads,
    weekUsers,
    weekProperties,
    paidItems,
    usersByRole,
    postingAccessApplications,
    customerRequests,
    leadUnlocks,
    unreadNotifications,
  ] = await Promise.all([
    User.countDocuments({ isDeleted: { $ne: true } }),
    Property.countDocuments({ isDeleted: { $ne: true } }),
    Property.countDocuments({ status: "pending", isDeleted: { $ne: true } }),
    Lead.countDocuments({ isDeleted: { $ne: true } }),
    Payment.countDocuments({ status: "paid" }),
    User.countDocuments({ "activePlan.expiresAt": { $gt: new Date() }, isDeleted: { $ne: true } }),
    Payment.countDocuments({ status: "failed" }),
    Lead.countDocuments({ createdAt: { $gte: today }, isDeleted: { $ne: true } }),
    Lead.countDocuments({ createdAt: { $gte: sevenDaysAgo }, isDeleted: { $ne: true } }),
    User.countDocuments({ createdAt: { $gte: sevenDaysAgo }, isDeleted: { $ne: true } }),
    Property.countDocuments({ createdAt: { $gte: sevenDaysAgo }, isDeleted: { $ne: true } }),
    Payment.find({ status: "paid" }).select("amount"),
    User.aggregate([{ $match: { isDeleted: { $ne: true } } }, { $group: { _id: "$role", count: { $sum: 1 } } }]),
    User.countDocuments({ role: { $in: ["seller", "agent", "broker", "builder"] }, canPostProperty: false, isDeleted: { $ne: true } }),
    CustomerRequest.countDocuments({ isDeleted: { $ne: true } }),
    LeadUnlock.countDocuments({ status: "paid" }),
    Notification.countDocuments({ readAt: null }),
  ]);

  const roleBreakdown = usersByRole.reduce((acc, item) => {
    acc[item._id] = item.count;
    return acc;
  }, {});

  res.json({
    users,
    properties,
    pendingProperties,
    leads,
    payments,
    activePlans,
    failedPayments,
    todayLeads,
    weekLeads,
    weekUsers,
    weekProperties,
    totalRevenue: sumAmount(paidItems),
    postingAccessApplications,
    customerRequests,
    leadUnlocks,
    unreadNotifications,
    buyers: roleBreakdown.buyer || 0,
    customers: roleBreakdown.customer || 0,
    sellers: roleBreakdown.seller || 0,
    agents: roleBreakdown.agent || 0,
    brokers: roleBreakdown.broker || 0,
    builders: roleBreakdown.builder || 0,
    admins: roleBreakdown.admin || 0,
  });
};

const getDashboardOverview = async (req, res) => {
  const [metrics, recentUsers, recentListings, recentLeads, recentPayments] = await Promise.all([
    (async () => {
      const result = {};
      const fakeRes = { json: (payload) => Object.assign(result, payload) };
      await getMetrics(req, fakeRes);
      return result;
    })(),
    User.find().select("name email role createdAt canPostProperty").sort("-createdAt").limit(8),
    Property.find().select("title status location createdAt price").populate("ownerId", "name role").sort("-createdAt").limit(8),
    Lead.find().select("intentType createdAt contactInfo").populate("propertyId", "title location").populate("userId", "name email").sort("-createdAt").limit(8),
    Payment.find().select("status amount transactionId createdAt").populate("userId", "name email").populate("planId", "name").sort("-createdAt").limit(8),
  ]);

  return res.json({
    metrics,
    queues: {
      pendingProperties: metrics.pendingProperties || 0,
      postingAccessApplications: metrics.postingAccessApplications || 0,
    },
    recent: {
      users: recentUsers,
      listings: recentListings,
      leads: recentLeads,
      payments: recentPayments,
    },
  });
};

const moderateProperty = async (req, res) => {
  const { status } = req.body;
  if (!["approved", "rejected", "pending"].includes(status)) {
    return res.status(422).json({ message: "Invalid status" });
  }

  const property = await Property.findById(req.params.id);
  if (!property) return res.status(404).json({ message: "Property not found" });

  property.status = status;
  if (status === "approved") {
    const now = new Date();
    const needsFeaturedRefresh = !property.featuredUntil || new Date(property.featuredUntil) <= now;
    if (needsFeaturedRefresh) {
      const until = new Date();
      until.setDate(until.getDate() + 7);
      property.featuredUntil = until;
    }
    property.promotionalScore = Math.max(property.promotionalScore || 0, 10);
  }

  await property.save();

  logActivity({
    action: "PROPERTY_MODERATED",
    entityType: "property",
    entityId: property._id,
    entityTitle: property.title,
    req,
    summary: `Admin set status of property "${property.title}" to "${status}"`,
    details: { status, title: property.title },
  });

  res.json(property);

  // WhatsApp property status notification (non-blocking)
  setImmediate(async () => {
    try {
      const owner = await User.findById(property.ownerId).select("name phone email");
      if (owner) {
        const { sendPropertyApprovedMessage, sendPropertyRejectedMessage } = require("../services/whatsapp/whatsappEvents.service");
        if (status === "approved") await sendPropertyApprovedMessage(property, owner);
        if (status === "rejected") await sendPropertyRejectedMessage(property, owner);
      }
    } catch (e) {
      console.error("[wa] moderate notification failed:", e.message);
    }
  });
};

const listPropertyApplications = async (req, res) => {
  const { page, limit, skip } = buildPagination(req.query.page, req.query.limit, 200);
  const query = { isDeleted: { $ne: true } };

  if (req.query.status && req.query.status !== "all") {
    query.status = req.query.status;
  } else if (!req.query.status) {
    query.status = "pending";
  }
  if (req.query.city) {
    query["location.city"] = new RegExp(req.query.city, "i");
  }
  if (req.query.listingType) {
    query.listingType = req.query.listingType;
  }
  if (req.query.ownerType) {
    query.ownerType = req.query.ownerType;
  }

  const [total, items] = await Promise.all([
    Property.countDocuments(query),
    Property.find(query)
      .populate("ownerId", "name email phone role")
      .sort("-createdAt")
      .skip(skip)
      .limit(limit),
  ]);

  return res.json({
    items,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
};

const listPostingAccessApplications = async (req, res) => {
  const { page, limit, skip } = buildPagination(req.query.page, req.query.limit);
  const query = {
    role: { $in: ["seller", "agent", "broker", "builder"] },
    canPostProperty: false,
  };

  if (req.query.role) {
    query.role = req.query.role;
  }
  if (req.query.search) {
    const rx = new RegExp(req.query.search, "i");
    query.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }

  const [total, items] = await Promise.all([
    User.countDocuments(query),
    User.find(query).select("name email role phone canPostProperty createdAt").sort("-createdAt").skip(skip).limit(limit),
  ]);

  return res.json({
    items,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
};

const listUsers = async (req, res) => {
  const reqLimit = req.query.limit ? Number(req.query.limit) : 200;
  const { page, limit, skip } = buildPagination(req.query.page, reqLimit, 500);
  const query = { isDeleted: { $ne: true } };

  if (req.query.role && req.query.role !== "all") query.role = req.query.role;
  if (req.query.status && req.query.status !== "all") query.status = req.query.status;
  if (req.query.canPostProperty === "true") query.canPostProperty = true;
  if (req.query.canPostProperty === "false") query.canPostProperty = false;
  if (req.query.search && req.query.search.trim()) {
    const rx = new RegExp(req.query.search.trim(), "i");
    query.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }

  const [total, items] = await Promise.all([
    User.countDocuments(query),
    User.find(query)
      .select("name email role status phone address adminNotes canPostProperty contactAccess leadCredits activePlan createdAt")
      .populate("activePlan.planId", "name category")
      .sort("-createdAt")
      .skip(skip)
      .limit(limit),
  ]);

  const userIds = items.map((item) => item._id);
  const propertyAgg = await Property.aggregate([
    { $match: { ownerId: { $in: userIds } } },
    { $group: { _id: "$ownerId", totalProperties: { $sum: 1 }, approvedProperties: { $sum: { $cond: [{ $eq: ["$status", "approved"] }, 1, 0] } }, pendingProperties: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } } } },
  ]);

  const customerReqAgg = await CustomerRequest.aggregate([
    { $match: { matchedAgents: { $in: userIds } } },
    { $unwind: "$matchedAgents" },
    { $match: { matchedAgents: { $in: userIds } } },
    { $group: { _id: "$matchedAgents", count: { $sum: 1 } } },
  ]);

  const unlockAgg = await LeadUnlock.aggregate([
    { $match: { agentId: { $in: userIds }, status: "paid" } },
    { $group: { _id: "$agentId", count: { $sum: 1 } } },
  ]);

  const propertyByOwner = propertyAgg.reduce((acc, row) => {
    acc[String(row._id)] = row;
    return acc;
  }, {});

  const agentMatches = customerReqAgg.reduce((acc, row) => {
    acc[String(row._id)] = row.count;
    return acc;
  }, {});
  const agentUnlocks = unlockAgg.reduce((acc, row) => {
    acc[String(row._id)] = row.count;
    return acc;
  }, {});

  const enriched = items.map((user) => {
    const p = propertyByOwner[String(user._id)] || { totalProperties: 0, approvedProperties: 0, pendingProperties: 0 };
    return {
      ...user.toObject(),
      activePlanName: user.activePlan?.planId?.name || null,
      propertyStats: {
        total: p.totalProperties || 0,
        approved: p.approvedProperties || 0,
        pending: p.pendingProperties || 0,
      },
      customerLeadStats: {
        got: agentMatches[String(user._id)] || 0,
        bought: agentUnlocks[String(user._id)] || 0,
      },
    };
  });

  res.json({
    items: enriched,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
};

const updatePostingAccess = async (req, res) => {
  const enabled = Boolean(req.body.enabled);
  const updated = await User.findByIdAndUpdate(
    req.params.id,
    { canPostProperty: enabled },
    { new: true, runValidators: true }
  ).select("name email role canPostProperty");

  if (!updated) return res.status(404).json({ message: "User not found" });
  return res.json({ message: `Posting access ${enabled ? "enabled" : "disabled"}`, user: updated });
};

const toggleUserStatus = async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const user = await User.findById(id);
  if (!user) return res.status(404).json({ message: "User not found" });

  if (String(user._id) === String(req.user._id)) {
    return res.status(400).json({ message: "You cannot change your own status" });
  }

  user.status = status;
  await user.save();

  await logActivity({
    action: "USER_STATUS_CHANGED",
    entityType: "user",
    entityId: user._id,
    entityTitle: user.name,
    req,
    summary: `Admin updated status of user "${user.name}" to "${status}"`,
    details: { status, user: user.name, email: user.email },
  });

  return res.json({ message: `User status updated to ${status}`, user });
};

const updateUserNotes = async (req, res) => {
  const { id } = req.params;
  const { notes } = req.body;
  const user = await User.findById(id);
  if (!user) return res.status(404).json({ message: "User not found" });

  user.adminNotes = notes;
  await user.save();

  await logActivity({
    action: "NOTES_UPDATED",
    entityType: "user",
    entityId: user._id,
    entityTitle: user.name,
    req,
    summary: `Admin updated internal notes for user "${user.name}"`,
    details: { notes },
  });

  return res.json({ message: "User notes updated", user });
};

const listAllLeads = async (req, res) => {
  const { page, limit, skip } = buildPagination(req.query.page, req.query.limit);
  const query = {};

  if (req.query.intentType) query.intentType = req.query.intentType;
  if (req.query.ownerId) query.ownerId = req.query.ownerId;
  if (req.query.dateFrom || req.query.dateTo) {
    query.createdAt = {};
    if (req.query.dateFrom) query.createdAt.$gte = new Date(req.query.dateFrom);
    if (req.query.dateTo) query.createdAt.$lte = new Date(req.query.dateTo);
  }

  const [total, items] = await Promise.all([
    Lead.countDocuments(query),
    Lead.find(query)
      .populate("propertyId", "title price location listingType status")
      .populate("userId", "name email phone")
      .populate("ownerId", "name email phone role")
      .populate("brokerAssignments.brokerId", "name email phone role")
      .sort("-createdAt")
      .skip(skip)
      .limit(limit),
  ]);

  return res.json({
    items,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
};

const assignLeadToBroker = async (req, res) => {
  const lead = await Lead.findById(req.params.id);
  if (!lead) return res.status(404).json({ message: "Lead not found" });

  const broker = await User.findOne({
    _id: req.body.brokerId,
    role: { $in: ["agent", "broker"] },
  }).select("_id name email role");
  if (!broker) return res.status(404).json({ message: "Broker/agent not found" });

  const exists = (lead.brokerAssignments || []).some((a) => String(a.brokerId) === String(broker._id));
  if (exists) return res.status(409).json({ message: "Broker already assigned to lead" });

  lead.brokerAssignments.push({
    brokerId: broker._id,
    status: "new",
  });
  await lead.save();

  return res.json({ message: "Lead assigned successfully", lead });
};

const updateLeadAssignmentStatus = async (req, res) => {
  const lead = await Lead.findById(req.params.id);
  if (!lead) return res.status(404).json({ message: "Lead not found" });

  const assignment = (lead.brokerAssignments || []).find((a) => String(a.brokerId) === String(req.params.brokerId));
  if (!assignment) return res.status(404).json({ message: "Broker assignment not found on lead" });

  assignment.status = req.body.status;
  if (req.body.status === "contacted" && !assignment.purchasedAt) {
    assignment.purchasedAt = new Date();
  }
  await lead.save();

  return res.json({ message: "Lead assignment updated", lead });
};

const listAllPayments = async (req, res) => {
  const { page, limit, skip } = buildPagination(req.query.page, req.query.limit);
  const query = {};

  if (req.query.status) query.status = req.query.status;
  if (req.query.userId) query.userId = req.query.userId;
  if (req.query.planId && mongoose.Types.ObjectId.isValid(req.query.planId)) {
    query.planId = req.query.planId;
  }
  if (req.query.dateFrom || req.query.dateTo) {
    query.createdAt = {};
    if (req.query.dateFrom) query.createdAt.$gte = new Date(req.query.dateFrom);
    if (req.query.dateTo) query.createdAt.$lte = new Date(req.query.dateTo);
  }

  const planOptionQuery = { ...query };
  delete planOptionQuery.planId;

  const [total, items, summary, usedPlanIds] = await Promise.all([
    Payment.countDocuments(query),
    Payment.find(query).populate("userId", "name email role").populate("planId", "name category").sort("-createdAt").skip(skip).limit(limit),
    Payment.find({ ...query, status: "paid" }).select("amount"),
    Payment.distinct("planId", planOptionQuery),
  ]);

  const planOptions = usedPlanIds.length
    ? await Plan.find({ _id: { $in: usedPlanIds.filter(Boolean) } })
      .select("name category")
      .sort({ name: 1 })
    : [];

  res.json({
    items,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    paidRevenue: sumAmount(summary),
    planOptions,
  });
};

const listCustomerRequests = async (req, res) => {
  const { page, limit, skip } = buildPagination(req.query.page, req.query.limit);
  const query = {};
  if (req.query.status) query.status = req.query.status;
  if (req.query.propertyType) query.propertyType = req.query.propertyType;
  if (req.query.city) query["location.city"] = new RegExp(req.query.city, "i");

  const [total, items] = await Promise.all([
    CustomerRequest.countDocuments(query),
    CustomerRequest.find(query)
      .populate("customerId", "name email phone role")
      .populate("matchedAgents", "name email role")
      .sort("-createdAt")
      .skip(skip)
      .limit(limit),
  ]);

  return res.json({
    items,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
};

const listLeadUnlocks = async (req, res) => {
  const { page, limit, skip } = buildPagination(req.query.page, req.query.limit);
  const query = {};
  if (req.query.status) query.status = req.query.status;
  if (req.query.agentId) query.agentId = req.query.agentId;

  const [total, items] = await Promise.all([
    LeadUnlock.countDocuments(query),
    LeadUnlock.find(query)
      .populate("agentId", "name email role")
      .populate("customerId", "name email phone role")
      .populate("customerRequestId", "location budgetMin budgetMax propertyType status")
      .sort("-createdAt")
      .skip(skip)
      .limit(limit),
  ]);

  return res.json({
    items,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
};

const getLeadPricing = async (req, res) => {
  const cachedPrice = cache.get("setting:lead_unlock_price");
  if (cachedPrice !== null) {
    return res.json({ value: cachedPrice });
  }

  let item = await SystemSetting.findOne({ key: "lead_unlock_price" }).lean();
  if (!item) {
    item = await SystemSetting.create({ key: "lead_unlock_price", value: 200 });
  }

  const price = Number(item.value) || 200;
  cache.set("setting:lead_unlock_price", price, 5 * 60 * 1000);
  return res.json({ value: price });
};

const updateLeadPricing = async (req, res) => {
  const value = Number(req.body.value);
  if (!Number.isFinite(value) || value < 0) {
    return res.status(422).json({ message: "Invalid lead unlock price" });
  }

  const item = await SystemSetting.findOneAndUpdate(
    { key: "lead_unlock_price" },
    { $set: { value } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  const price = Number(item.value) || 200;
  cache.del("setting:lead_unlock_price");
  cache.set("setting:lead_unlock_price", price, 5 * 60 * 1000);
  return res.json({ value: price, message: "Lead unlock price updated" });
};

const getRecentActivity = async (req, res) => {
  const [recentUsers, recentProperties, recentLeads, recentPayments] = await Promise.all([
    User.find().select("name email role createdAt").sort("-createdAt").limit(10),
    Property.find().select("title status location createdAt").populate("ownerId", "name role").sort("-createdAt").limit(10),
    Lead.find().select("intentType createdAt").populate("userId", "name").populate("propertyId", "title").sort("-createdAt").limit(10),
    Payment.find().select("status amount transactionId createdAt").populate("userId", "name").populate("planId", "name").sort("-createdAt").limit(10),
  ]);

  return res.json({
    users: recentUsers,
    properties: recentProperties,
    leads: recentLeads,
    payments: recentPayments,
  });
};

const sendAdminEmail = async (req, res) => {
  try {
    const { userIds, subject, message, isBroadcast } = req.body;
    
    if (!subject || !message) {
      return res.status(400).json({ message: "Subject and message are required" });
    }

    // Get recipient email addresses
    let emails = [];
    let recipientName = "User";

    if (isBroadcast) {
      const users = await User.find({ status: "active" }).select("email name");
      emails = users.map(u => u.email).filter(Boolean);
      recipientName = "Valued Member";
    } else if (userIds && userIds.length > 0) {
      const users = await User.find({ _id: { $in: userIds } }).select("email name");
      emails = users.map(u => u.email).filter(Boolean);
      if (users.length > 0) {
        recipientName = users[0].name || "User";
      }
    }

    if (emails.length === 0) {
      return res.status(400).json({ message: "No valid email addresses found." });
    }

    // Generate email HTML content
    const htmlContent = generateHtmlEmail({
      name: recipientName,
      title: subject,
      message: message,
      buttonText: "Visit Dashboard",
      buttonUrl: process.env.CLIENT_URL || "http://localhost:5173",
      type: "general",
    });

    // Send emails via EmailJS
    if (emails.length === 1) {
      // Single email
      const result = await sendEmail({
        to: emails[0],
        subject: subject,
        html: htmlContent,
        text: message, // Fallback plain text
      });
      
      if (!result) {
        return res.status(500).json({ 
          message: "Failed to send email. Check server logs for EmailJS errors.",
          details: "Email service returned an error. Verify EMAILJS credentials."
        });
      }
    } else {
      // Bulk emails
      const results = await sendBulkEmail({
        to: emails,
        subject: subject,
        html: htmlContent,
        text: message,
      });

      const successCount = results.filter(r => r).length;
      if (successCount === 0) {
        return res.status(500).json({ 
          message: "Failed to send emails. Check server logs for details.",
          details: "All email sends failed. Verify EMAILJS configuration."
        });
      }
    }

    return res.json({ 
      message: `Email sent successfully to ${emails.length} user(s).` 
    });
  } catch (error) {
    console.error("[sendAdminEmail] Error:", error.message);
    return res.status(500).json({ 
      message: "Error sending email", 
      error: error.message 
    });
  }
};

const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (String(user._id) === String(req.user._id)) {
      return res.status(400).json({ message: "You cannot delete yourself" });
    }

    user.isDeleted = true;
    user.deletedAt = new Date();
    user.deletedBy = req.user._id;
    user.deleteReason = req.body?.reason || "Moved to Recycle Bin by admin";
    await user.save();

    // Soft delete user properties
    await Property.updateMany(
      { ownerId: id, isDeleted: { $ne: true } },
      {
        $set: {
          isDeleted: true,
          deletedAt: new Date(),
          deletedBy: req.user._id,
          deletedWithUser: true,
          deleteReason: "Owner account moved to Recycle Bin",
        },
      }
    );

    // Soft delete user leads
    await Lead.updateMany(
      { userId: id, isDeleted: { $ne: true } },
      {
        $set: {
          isDeleted: true,
          deletedAt: new Date(),
          deletedBy: req.user._id,
        },
      }
    );

    await logActivity({
      action: "USER_DELETED_SOFT",
      entityType: "user",
      entityId: user._id,
      entityTitle: user.name,
      req,
      summary: `Admin moved user "${user.name}" (${user.email || user.phone}) to Recycle Bin`,
      details: { name: user.name, email: user.email, role: user.role },
    });

    return res.json({ message: `User "${user.name}" moved to Recycle Bin`, user });
  } catch (error) {
    console.error("[deleteUser] Error:", error.message);
    return res.status(500).json({ message: "Error deleting user", error: error.message });
  }
};

const deleteLead = async (req, res) => {
  try {
    const { id } = req.params;
    const lead = await Lead.findById(id);
    if (!lead) return res.status(404).json({ message: "Lead not found" });

    lead.isDeleted = true;
    lead.deletedAt = new Date();
    lead.deletedBy = req.user._id;
    await lead.save();

    await logActivity({
      action: "LEAD_DELETED_SOFT",
      entityType: "lead",
      entityId: lead._id,
      entityTitle: `Inquiry (${lead.intentType || "lead"})`,
      req,
      summary: `Admin moved inquiry lead to Recycle Bin`,
    });

    return res.json({ message: "Inquiry lead moved to Recycle Bin" });
  } catch (error) {
    console.error("[deleteLead] Error:", error.message);
    return res.status(500).json({ message: "Error deleting lead", error: error.message });
  }
};

const deleteCustomerRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const request = await CustomerRequest.findById(id);
    if (!request) return res.status(404).json({ message: "Property request not found" });

    request.isDeleted = true;
    request.deletedAt = new Date();
    request.deletedBy = req.user._id;
    await request.save();

    await logActivity({
      action: "CUSTOMER_REQUEST_DELETED_SOFT",
      entityType: "customer_request",
      entityId: request._id,
      entityTitle: request.customerName,
      req,
      summary: `Admin moved property request for "${request.customerName}" to Recycle Bin`,
    });

    return res.json({ message: "Property request moved to Recycle Bin" });
  } catch (error) {
    console.error("[deleteCustomerRequest] Error:", error.message);
    return res.status(500).json({ message: "Error deleting property request", error: error.message });
  }
};

const deleteLeadUnlock = async (req, res) => {
  try {
    const { id } = req.params;
    const unlock = await LeadUnlock.findById(id);
    if (!unlock) return res.status(404).json({ message: "Lead unlock record not found" });

    await LeadUnlock.findByIdAndDelete(id);
    return res.json({ message: "Lead unlock record deleted successfully" });
  } catch (error) {
    console.error("[deleteLeadUnlock] Error:", error.message);
    return res.status(500).json({ message: "Error deleting lead unlock record", error: error.message });
  }
};

const updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;
    const allowedRoles = ["buyer", "customer", "seller", "agent", "broker", "builder", "admin"];
    if (!allowedRoles.includes(role)) {
      return res.status(400).json({ message: "Invalid role specified" });
    }

    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: "User not found" });

    const prevRole = user.role;
    user.role = role;
    await user.save();

    await logActivity({
      action: "USER_ROLE_CHANGED",
      entityType: "user",
      entityId: user._id,
      entityTitle: user.name,
      req,
      summary: `Admin changed role of user "${user.name}" from ${prevRole} to ${role}`,
      details: { previousRole: prevRole, newRole: role, userName: user.name },
    });

    return res.json({ message: `User role updated to ${role}`, user });
  } catch (error) {
    console.error("[updateUserRole] Error:", error.message);
    return res.status(500).json({ message: "Error updating user role", error: error.message });
  }
};

const giveAllAccess = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: "User not found" });

    user.canPostProperty = true;
    user.status = "active";
    user.contactAccess = {
      monthlyLimit: 9999,
      usedCount: 0,
      isPremium: true,
      resetAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    };
    user.leadCredits = Math.max(user.leadCredits || 0, 999);
    user.customerLeadCredits = Math.max(user.customerLeadCredits || 0, 999);

    const oneYear = new Date();
    oneYear.setFullYear(oneYear.getFullYear() + 1);

    user.activePlan = {
      expiresAt: oneYear,
      listingLimit: 999,
      listingsUsed: 0,
      isBoosted: true,
      contactUnlocks: 999,
      leadCredits: 999,
      boostDays: 365,
    };

    await user.save();

    return res.json({ message: `Full access, posting permissions, contact unlocks, and credits granted to ${user.name}`, user });
  } catch (error) {
    console.error("[giveAllAccess] Error:", error.message);
    return res.status(500).json({ message: "Error granting full access", error: error.message });
  }
};

const listRoleChangeRequests = async (req, res) => {
  try {
    const { page, limit, skip } = buildPagination(req.query.page, req.query.limit);
    const query = {};
    if (req.query.status) query.status = req.query.status;

    const [total, items] = await Promise.all([
      RoleChangeRequest.countDocuments(query),
      RoleChangeRequest.find(query)
        .populate("userId", "name email phone role")
        .sort("-createdAt")
        .skip(skip)
        .limit(limit),
    ]);

    return res.json({
      items,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    console.error("[listRoleChangeRequests] Error:", error.message);
    return res.status(500).json({ message: "Error listing role change requests", error: error.message });
  }
};

const approveRoleChangeRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { adminNotes } = req.body;

    const request = await RoleChangeRequest.findById(id);
    if (!request) return res.status(404).json({ message: "Role change request not found" });

    if (request.status !== "pending") {
      return res.status(400).json({ message: `Request is already ${request.status}` });
    }

    request.status = "approved";
    if (adminNotes) request.adminNotes = adminNotes;
    await request.save();

    const user = await User.findByIdAndUpdate(
      request.userId,
      { role: request.requestedRole },
      { new: true }
    );

    return res.json({ message: `Role change approved. User role updated to ${request.requestedRole}`, request, user });
  } catch (error) {
    console.error("[approveRoleChangeRequest] Error:", error.message);
    return res.status(500).json({ message: "Error approving role change request", error: error.message });
  }
};

const rejectRoleChangeRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { adminNotes } = req.body;

    const request = await RoleChangeRequest.findById(id);
    if (!request) return res.status(404).json({ message: "Role change request not found" });

    request.status = "rejected";
    if (adminNotes) request.adminNotes = adminNotes;
    await request.save();

    return res.json({ message: "Role change request rejected", request });
  } catch (error) {
    console.error("[rejectRoleChangeRequest] Error:", error.message);
    return res.status(500).json({ message: "Error rejecting role change request", error: error.message });
  }
};

module.exports = {
  getMetrics,
  getDashboardOverview,
  moderateProperty,
  listPropertyApplications,
  listPostingAccessApplications,
  listUsers,
  updatePostingAccess,
  toggleUserStatus,
  updateUserNotes,
  updateUserRole,
  giveAllAccess,
  listRoleChangeRequests,
  approveRoleChangeRequest,
  rejectRoleChangeRequest,
  listAllLeads,
  assignLeadToBroker,
  updateLeadAssignmentStatus,
  listAllPayments,
  listCustomerRequests,
  listLeadUnlocks,
  getLeadPricing,
  updateLeadPricing,
  getRecentActivity,
  sendAdminEmail,
  deleteUser,
  deleteLead,
  deleteCustomerRequest,
  deleteLeadUnlock,
};

