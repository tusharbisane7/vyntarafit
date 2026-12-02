import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
  {
    gymId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Gym",
      required: true,
      index: true
    },
    memberId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Member",
      required: true,
      index: true
    },
    // Identifies which membership period this payment belongs to.
    membershipStartDate: {
      type: Date,
      required: true
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 1
    },
    method: {
      type: String,
      enum: ["cash", "upi", "other"],
      required: true
    },
    note: {
      type: String,
      default: "",
      maxlength: 300
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    status: {
      type: String,
      enum: ["recorded", "reversed"],
      default: "recorded"
    }
  },
  { timestamps: true }
);

paymentSchema.index({
  gymId: 1,
  memberId: 1,
  membershipStartDate: 1,
  createdAt: -1
});

export default mongoose.model("Payment", paymentSchema);
