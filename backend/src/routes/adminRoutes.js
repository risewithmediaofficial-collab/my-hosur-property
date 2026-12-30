const express = require("express");
const { body } = require("express-validator");
const auth = require("../middleware/auth");
const authorize = require("../middleware/role");
const validate = require("../middleware/validate");
const ctrl = require("../controllers/adminController");

const router = express.Router();

router.use(auth, authorize("admin"));
router.get("/metrics", ctrl.getMetrics);
router.get("/dashboard", ctrl.getDashboardOverview);
router.get("/activity/recent", ctrl.getRecentActivity);
router.get("/applications/properties", ctrl.listPropertyApplications);
router.get("/applications/posting-access", ctrl.listPostingAccessApplications);
router.get("/users", ctrl.listUsers);
router.patch("/users/:id/posting-access", [body("enabled").isBoolean()], validate, ctrl.updatePostingAccess);
router.patch("/users/:id/status", [body("status").isIn(["active", "deactivated"])], validate, ctrl.toggleUserStatus);
router.patch("/users/:id/role", [body("role").isIn(["buyer", "customer", "seller", "agent", "broker", "builder", "admin"])], validate, ctrl.updateUserRole);
router.post("/users/:id/give-all-access", ctrl.giveAllAccess);
router.get("/role-change-requests", ctrl.listRoleChangeRequests);
router.patch("/role-change-requests/:id/approve", ctrl.approveRoleChangeRequest);
router.patch("/role-change-requests/:id/reject", ctrl.rejectRoleChangeRequest);
router.delete("/users/:id", ctrl.deleteUser);
router.patch("/users/:id/notes", [body("notes").optional().isString()], validate, ctrl.updateUserNotes);
router.post("/users/email", [
  body("subject").notEmpty().withMessage("Subject is required"),
  body("message").notEmpty().withMessage("Message is required")
], validate, ctrl.sendAdminEmail);
router.get("/leads", ctrl.listAllLeads);
router.delete("/leads/:id", ctrl.deleteLead);
router.get("/customer-requests", ctrl.listCustomerRequests);
router.delete("/customer-requests/:id", ctrl.deleteCustomerRequest);
router.get("/lead-unlocks", ctrl.listLeadUnlocks);
router.delete("/lead-unlocks/:id", ctrl.deleteLeadUnlock);
router.get("/settings/lead-price", ctrl.getLeadPricing);
router.patch("/settings/lead-price", [body("value").isNumeric()], validate, ctrl.updateLeadPricing);
router.patch("/leads/:id/assign", [body("brokerId").isMongoId()], validate, ctrl.assignLeadToBroker);
router.patch(
  "/leads/:id/brokers/:brokerId/status",
  [body("status").isIn(["new", "contacted", "converted"])],
  validate,
  ctrl.updateLeadAssignmentStatus
);
router.get("/payments", ctrl.listAllPayments);
router.patch("/properties/:id/status", [body("status").isIn(["approved", "rejected", "pending"])], validate, ctrl.moderateProperty);

const paymentCtrl = require("../controllers/paymentController");
router.get("/payment-requests", paymentCtrl.getAdminPaymentRequests);
router.put("/payment-request/:id/approve", paymentCtrl.approvePaymentRequest);
router.put("/payment-request/:id/reject", paymentCtrl.rejectPaymentRequest);

const recycleBinCtrl = require("../controllers/recycleBinController");
router.get("/recycle-bin", recycleBinCtrl.getRecycleBinItems);
router.post("/recycle-bin/:type/:id/restore", recycleBinCtrl.restoreItem);
router.delete("/recycle-bin/:type/:id/permanent", recycleBinCtrl.permanentlyDeleteItem);
router.delete("/recycle-bin/empty", recycleBinCtrl.emptyRecycleBin);

const activityLogCtrl = require("../controllers/activityLogController");
router.get("/activity-logs", activityLogCtrl.getActivityLogs);

const visitorLeadCtrl = require("../controllers/visitorLeadController");
router.get("/visitor-leads", visitorLeadCtrl.getVisitorLeads);
router.delete("/visitor-leads/:id", visitorLeadCtrl.deleteVisitorLead);

module.exports = router;

