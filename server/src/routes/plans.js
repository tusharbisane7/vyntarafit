import { Router } from "express";
import Plan from "../models/Plan.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const plans = await Plan.find({ gymId: req.user.gymId }).sort({ createdAt: -1 });
    res.json({ plans });
  } catch (error) { next(error); }
});

router.post("/", async (req, res, next) => {
  try {
    const { name, durationDays, priceRupees } = req.body;
    const duration = Number(durationDays);
    const price = Number(priceRupees);
    if (!name?.trim() || !Number.isInteger(duration) || duration < 1 || duration > 3660 ||
        !Number.isFinite(price) || price < 0 || !Number.isInteger(Math.round(price * 100))) {
      return res.status(400).json({ message: "Enter a plan name, valid duration and non-negative price" });
    }
    const plan = await Plan.create({
      gymId: req.user.gymId, name: name.trim(),
      durationDays: duration, pricePaise: Math.round(price * 100)
    });
    res.status(201).json({ plan });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "A plan with this name already exists" });
    next(error);
  }
});

export default router;
