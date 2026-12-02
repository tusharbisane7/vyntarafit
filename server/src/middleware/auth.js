import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Gym from "../models/Gym.js";

export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: "Authentication required" });

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).select("-passwordHash");
    if (!user) return res.status(401).json({ message: "Invalid session" });

    const gym = await Gym.findById(user.gymId);
    if (!gym || gym.status !== "active") {
      return res.status(403).json({ message: "Gym account is unavailable" });
    }

    req.user = user;
    req.gym = gym;
    next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired session" });
  }
}
