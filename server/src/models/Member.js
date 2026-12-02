
import mongoose from "mongoose";

const membershipHistorySchema = new mongoose.Schema({
  planId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Plan",
    required: true
  },
  startDate: { type: Date, required: true },
  expiryDate: { type: Date, required: true },
  renewedAt: { type: Date, default: Date.now }
}, { _id: false });

const memberSchema = new mongoose.Schema({
  gymId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Gym",
    required: true,
    index: true
  },

  memberCode: { type: String, required: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  phone: { type: String, required: true, trim: true },
  email: { type: String, trim: true, lowercase: true, default: "" },
  notes: { type: String, trim: true, maxlength: 500, default: "" },

  planId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Plan",
    required: true
  },

  startDate: { type: Date, required: true },
  expiryDate: { type: Date, required: true },

  membershipStatus: {
    type: String,
    enum: ["active", "expired", "paused"],
    default: "active"
  },

  paymentStatus: {
    type: String,
    enum: ["pending", "paid", "failed"],
    default: "pending"
  },

whatsappConsent: {
  type: Boolean,
  default: false
},

whatsappConsentAt: {
  type: Date,
  default: null
},

  membershipHistory: {
    type: [membershipHistorySchema],
    default: []
  },

  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }

}, { timestamps: true });

memberSchema.index({ gymId: 1, phone: 1 }, { unique: true });
memberSchema.index({ gymId: 1, memberCode: 1 }, { unique: true });
memberSchema.index({ gymId: 1, expiryDate: 1 });
memberSchema.index({ gymId: 1, isDeleted: 1 });

export default mongoose.model("Member", memberSchema);
