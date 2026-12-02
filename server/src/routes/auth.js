import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Gym from "../models/Gym.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

function slugify(value) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
function makeToken(user) {
  return jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d"
  });
}

router.post("/register", async (req, res, next) => {
  try {
    const { gymName, ownerName, email, password } = req.body;
    if (![gymName, ownerName, email, password].every(v => typeof v === "string" && v.trim())) {
      return res.status(400).json({ message: "Gym name, owner name, email and password are required" });
    }
    if (password.length < 10) return res.status(400).json({ message: "Password must be at least 10 characters" });
    const normalizedEmail = email.trim().toLowerCase();
    if (await User.exists({ email: normalizedEmail })) {
      return res.status(409).json({ message: "An account with this email already exists" });
    }

    const baseSlug = slugify(gymName) || "gym";
    const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 7)}`;
    const gym = await Gym.create({ name: gymName.trim(), slug });
    const passwordHash = await bcrypt.hash(password, 12);

    let user;
    try {
      user = await User.create({
        gymId: gym._id, name: ownerName.trim(),
        email: normalizedEmail, passwordHash, role: "owner"
      });
    } catch (error) {
      await Gym.findByIdAndDelete(gym._id);
      throw error;
    }

    res.status(201).json({
      token: makeToken(user),
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
      gym: { id: gym._id, name: gym.name, timezone: gym.timezone }
    });
  } catch (error) { next(error); }
});

router.post("/login", async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: "Email or password is incorrect" });
    }
    const gym = await Gym.findById(user.gymId);
    if (!gym || gym.status !== "active") return res.status(403).json({ message: "Gym account is unavailable" });
    res.json({
      token: makeToken(user),
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
      gym: { id: gym._id, name: gym.name, timezone: gym.timezone }
    });
  } catch (error) { next(error); }
});

router.get("/me", requireAuth, (req, res) => {
  res.json({
    user: { id: req.user._id, name: req.user.name, email: req.user.email, role: req.user.role },
    gym: { id: req.gym._id, name: req.gym.name, timezone: req.gym.timezone }
  });
});

export default router;
