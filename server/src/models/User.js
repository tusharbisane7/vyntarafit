import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  gymId: { type: mongoose.Schema.Types.ObjectId, ref: "Gym", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ["owner", "staff"], default: "owner" }
}, { timestamps: true });

userSchema.index({ email: 1 }, { unique: true });
export default mongoose.model("User", userSchema);
