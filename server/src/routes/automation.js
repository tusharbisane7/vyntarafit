
import express from "express";
import crypto from "crypto";
import Member from "../models/Member.js";
import ReminderLog from "../models/ReminderLog.js";

const router = express.Router();

function requireAutomationSecret(req, res, next) {
  const supplied = req.headers["x-vyntarafit-automation-secret"];
  const expected = process.env.N8N_EXPIRY_SECRET;

  if (!expected || typeof supplied !== "string") {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);

  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  next();
}

function getIndiaDayRange(daysAhead) {
  const now = new Date();

  const indiaDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(now);

  const [year, month, day] = indiaDate.split("-").map(Number);

  const target = new Date(Date.UTC(year, month - 1, day + daysAhead));
  const targetDate = target.toISOString().slice(0, 10);

  return {
    start: new Date(`${targetDate}T00:00:00+05:30`),
    end: new Date(
      new Date(`${targetDate}T00:00:00+05:30`).getTime() +
      24 * 60 * 60 * 1000
    )
  };
}

// GET /api/automation/expiring-members?days=3
router.get("/expiring-members", requireAutomationSecret, async (req, res) => {
  try {
    const days = Number(req.query.days ?? 3);

    if (days !== 3) {
      return res.status(400).json({ message: "Only 3-day reminders are supported" });
    }

    const { start, end } = getIndiaDayRange(3);

    const members = await Member.find({
      expiryDate: { $gte: start, $lt: end },
      membershipStatus: "active",
      whatsappConsent: true,
      isDeleted: { $ne: true },
      phone: { $exists: true, $ne: "" }
    })
      .select("_id gymId name phone expiryDate")
      .lean();

    if (!members.length) {
      return res.json({ count: 0, members: [] });
    }

    const memberIds = members.map(member => member._id);

    const alreadySent = await ReminderLog.find({
      memberId: { $in: memberIds },
      reminderType: "expiry_3_day",
      expiryDate: { $gte: start, $lt: end }
    }).select("memberId").lean();

    const sentIds = new Set(
      alreadySent.map(log => log.memberId.toString())
    );

    const eligible = members
      .filter(member => !sentIds.has(member._id.toString()))
      .map(member => ({
        memberId: member._id,
        gymId: member.gymId,
        memberName: member.name,
        phone: member.phone,
        expiryDate: member.expiryDate
      }));

    return res.json({
      count: eligible.length,
      members: eligible
    });
  } catch (error) {
    console.error("Expiry reminder fetch failed:", error);
    return res.status(500).json({ message: "Could not fetch expiry reminders" });
  }
});

// POST /api/automation/expiring-members/:memberId/sent
router.post(
  "/expiring-members/:memberId/sent",
  requireAutomationSecret,
  async (req, res) => {
    try {
      const { expiryDate } = req.body;

      if (!expiryDate || !crypto.randomUUID) {
        return res.status(400).json({ message: "Valid expiryDate required" });
      }

      const member = await Member.findOne({
        _id: req.params.memberId,
        expiryDate,
        membershipStatus: "active",
        whatsappConsent: true,
        isDeleted: { $ne: true }
      }).select("_id gymId expiryDate");

      if (!member) {
        return res.status(404).json({ message: "Eligible member not found" });
      }

      await ReminderLog.updateOne(
        {
          gymId: member.gymId,
          memberId: member._id,
          reminderType: "expiry_3_day",
          expiryDate: member.expiryDate
        },
        {
          $setOnInsert: {
            sentAt: new Date()
          }
        },
        { upsert: true }
      );

      return res.json({ success: true });
    } catch (error) {
      if (error.code === 11000) {
        return res.json({ success: true, duplicate: true });
      }

      console.error("Expiry reminder log failed:", error);
      return res.status(500).json({ message: "Could not record reminder" });
    }
  }
);

export default router;
