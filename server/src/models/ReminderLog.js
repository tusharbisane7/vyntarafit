
import mongoose from "mongoose";

const reminderLogSchema = new mongoose.Schema(
  {
    gymId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true
    },
    memberId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true
    },
    reminderType: {
      type: String,
      required: true
    },
    expiryDate: {
      type: Date,
      required: true
    },
    sentAt: {
      type: Date,
      default: Date.now
    }
  },
  { timestamps: true }
);

reminderLogSchema.index(
  { gymId: 1, memberId: 1, reminderType: 1, expiryDate: 1 },
  { unique: true }
);

export default mongoose.model("ReminderLog", reminderLogSchema);
