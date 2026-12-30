const mongoose = require("mongoose");

const visitorLeadSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: "" },
    place: { type: String, required: true, trim: true },
    roleInterest: {
      type: String,
      enum: ["Buyers", "Sellers", "Rent & Lease", "Tenants", "JV/JD", "Agent"],
      required: true,
    },
    termsAccepted: { type: Boolean, default: true },
    cookiesAccepted: { type: Boolean, default: true },
    cacheAccepted: { type: Boolean, default: true },
    consentAcceptedAt: { type: Date, default: Date.now },
    sourcePage: { type: String, trim: true, default: "/" },
  },
  { timestamps: true }
);

visitorLeadSchema.index({ createdAt: -1 });
visitorLeadSchema.index({ roleInterest: 1, createdAt: -1 });
visitorLeadSchema.index({ phone: 1 });

module.exports = mongoose.model("VisitorLead", visitorLeadSchema);
