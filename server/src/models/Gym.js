import mongoose from "mongoose";

const gymSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  timezone: { type: String, default: "Asia/Kolkata" },
  status: { type: String, enum: ["active", "suspended"], default: "active" }
}, { timestamps: true });

export default mongoose.model("Gym", gymSchema);
