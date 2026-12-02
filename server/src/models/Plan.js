import mongoose from "mongoose";

const planSchema = new mongoose.Schema({
  gymId: { type: mongoose.Schema.Types.ObjectId, ref: "Gym", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  durationDays: { type: Number, required: true, min: 1, max: 3660 },
  pricePaise: { type: Number, required: true, min: 0 },
  active: { type: Boolean, default: true }
}, { timestamps: true });

planSchema.index({ gymId: 1, name: 1 }, { unique: true });
export default mongoose.model("Plan", planSchema);
