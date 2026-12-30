const express = require("express");
const { submitVisitorLead } = require("../controllers/visitorLeadController");

const router = express.Router();

const requestWindows = new Map();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 15;

const visitorRateLimit = (req, res, next) => {
  const key = req.ip || "unknown";
  const now = Date.now();
  const entry = requestWindows.get(key);

  if (!entry || now - entry.windowStart >= WINDOW_MS) {
    requestWindows.set(key, { count: 1, windowStart: now });
    return next();
  }

  if (entry.count >= MAX_REQUESTS) {
    return res.status(429).json({
      success: false,
      code: "RATE_LIMIT_EXCEEDED",
      message: "Too many submissions from your connection. Please wait a few minutes and try again.",
    });
  }

  entry.count += 1;
  return next();
};

router.post("/", visitorRateLimit, submitVisitorLead);

module.exports = router;
