const express = require("express");
const { body } = require("express-validator");
const auth = require("../middleware/auth");
const validate = require("../middleware/validate");
const ctrl = require("../controllers/userController");

const router = express.Router();

router.get("/saved", auth, ctrl.getSavedProperties);
router.post("/saved/toggle", auth, [body("propertyId").isMongoId()], validate, ctrl.toggleSavedProperty);
router.put(
  "/profile",
  auth,
  [
    body("name").optional().trim().notEmpty().withMessage("Name cannot be empty"),
    body("phone").optional().trim(),
    body("email").isEmail().normalizeEmail(),
    body("address").trim().notEmpty().withMessage("Address is required"),
    body("role").isIn(["buyer", "customer", "seller", "agent", "broker", "builder"]).withMessage("Invalid role option"),
  ],
  validate,
  ctrl.updateProfile
);

router.post(
  "/role-change-request",
  auth,
  [
    body("requestedRole").isIn(["buyer", "customer", "seller", "agent", "broker", "builder"]).withMessage("Invalid requested role"),
    body("reason").optional().isString(),
  ],
  validate,
  ctrl.requestRoleChange
);
router.get("/role-change-requests", auth, ctrl.getMyRoleChangeRequests);

module.exports = router;
