
import { Router } from "express";
import mongoose from "mongoose";

import Member from "../models/Member.js";
import Plan from "../models/Plan.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.use(requireAuth);

// Normalize phone number
function normalizePhone(value) {
  return String(value || "").replace(/[^\d]/g, "");
}

// Calculate membership expiry
function addDays(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

// Escape search input for regex
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ==========================================
// SEND MEMBER CREATED EVENT TO N8N
// ==========================================

async function notifyN8nMemberCreated(member) {
  if (!member.whatsappConsent) return;

  const webhookUrl = process.env.N8N_MEMBER_CREATED_WEBHOOK_URL;
  const webhookSecret = process.env.N8N_WEBHOOK_SECRET;

  if (!webhookUrl || !webhookSecret) {
    console.error("n8n webhook configuration is missing");
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-vyntarafit-secret": webhookSecret
      },
      body: JSON.stringify({
        event: "member.created",
        gymId: String(member.gymId),
        memberId: String(member._id),
        memberName: member.name,
        phone: member.phone,
        whatsappConsent: member.whatsappConsent
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      console.error(
        "n8n webhook returned status:",
        response.status
      );
    } else {
      console.log("Member-created event sent to n8n");
    }
  } catch (error) {
    console.error("n8n notification failed:", error.message);
  } finally {
    clearTimeout(timeout);
  }
}

// ==========================================
// GET ALL MEMBERS + SEARCH + FILTER
// GET /api/members
// ==========================================

router.get("/", async (req, res, next) => {
  try {
    const {
      q = "",
      status = "",
      page = 1,
      limit = 100
    } = req.query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageLimit = Math.min(500, Math.max(1, Number(limit) || 100));

    const filter = {
      gymId: req.user.gymId,
      isDeleted: { $ne: true }
    };

    if (String(q).trim()) {
      const search = escapeRegex(String(q).trim().slice(0, 80));

      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { phone: { $regex: search } },
        { memberCode: { $regex: search, $options: "i" } }
      ];
    }

    const now = new Date();

    if (status === "active") {
      filter.membershipStatus = "active";
      filter.expiryDate = { $gte: now };
    }

    if (status === "expired") {
      filter.expiryDate = { $lt: now };
    }

    if (status === "paused") {
      filter.membershipStatus = "paused";
    }

    const [members, total] = await Promise.all([
      Member.find(filter)
        .populate("planId", "name durationDays pricePaise")
        .sort({ createdAt: -1 })
        .skip((currentPage - 1) * pageLimit)
        .limit(pageLimit),

      Member.countDocuments(filter)
    ]);

    res.json({
      members,
      total,
      page: currentPage,
      limit: pageLimit,
      pages: Math.ceil(total / pageLimit)
    });

  } catch (error) {
    next(error);
  }
});

// ==========================================
// GET SINGLE MEMBER
// GET /api/members/:id
// ==========================================

router.get("/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid member ID"
      });
    }

    const member = await Member.findOne({
      _id: req.params.id,
      gymId: req.user.gymId,
      isDeleted: { $ne: true }
    }).populate("planId", "name durationDays pricePaise");

    if (!member) {
      return res.status(404).json({
        message: "Member not found"
      });
    }

    res.json({ member });

  } catch (error) {
    next(error);
  }
});

// ==========================================
// CREATE NEW MEMBER
// POST /api/members
// ==========================================

router.post("/", async (req, res, next) => {
  try {
    const {
      name,
      phone,
      planId,
      startDate,
      whatsappConsent
    } = req.body;

    const normalizedPhone = normalizePhone(phone);

    if (
      !name ||
      !String(name).trim() ||
      String(name).trim().length > 100 ||
      normalizedPhone.length < 10 ||
      normalizedPhone.length > 15 ||
      !mongoose.isValidObjectId(planId)
    ) {
      return res.status(400).json({
        message: "Enter a valid name, phone number and plan"
      });
    }

    // Check plan belongs to this gym
    const plan = await Plan.findOne({
      _id: planId,
      gymId: req.user.gymId,
      active: true
    });

    if (!plan) {
      return res.status(400).json({
        message: "Selected plan is not available for this gym"
      });
    }

    const durationDays = Number(plan.durationDays);

    if (
      !Number.isInteger(durationDays) ||
      durationDays < 1 ||
      durationDays > 3660
    ) {
      return res.status(400).json({
        message: "Invalid membership plan duration"
      });
    }

    const start = startDate
      ? new Date(startDate)
      : new Date();

    if (Number.isNaN(start.getTime())) {
      return res.status(400).json({
        message: "Invalid start date"
      });
    }

    // Check duplicate phone within this gym
    const existingMember = await Member.findOne({
      gymId: req.user.gymId,
      phone: normalizedPhone
    });

    if (existingMember) {
      return res.status(409).json({
        message: "This phone number is already registered in this gym"
      });
    }

    // Generate member code
    const count = await Member.countDocuments({
      gymId: req.user.gymId
    });

    const memberCode =
      `MEM${String(count + 1).padStart(6, "0")}`;

    const expiryDate = addDays(start, durationDays);

    const consentGiven = whatsappConsent === true;

    const member = await Member.create({
      gymId: req.user.gymId,
      memberCode,
      name: String(name).trim(),
      phone: normalizedPhone,
      planId: plan._id,
      startDate: start,
      expiryDate,
      membershipStatus: "active",
      paymentStatus: "pending",
      whatsappConsent: consentGiven,
      whatsappConsentAt: consentGiven ? new Date() : null
    });

    await member.populate(
      "planId",
      "name durationDays pricePaise"
    );

    // Send event to n8n without delaying member registration
    void notifyN8nMemberCreated(member);

    res.status(201).json({
      message: "Member registered successfully",
      member
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "Duplicate member phone number or member code"
      });
    }

    next(error);
  }
});

// ==========================================
// UPDATE MEMBER
// PATCH /api/members/:id
// ==========================================

router.patch("/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid member ID"
      });
    }

    const allowedFields = [
      "name",
      "phone",
      "email",
      "notes"
    ];

    const update = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        update[field] = req.body[field];
      }
    }

    if (!Object.keys(update).length) {
      return res.status(400).json({
        message: "No valid update fields provided"
      });
    }

    if (update.name !== undefined) {
      update.name = String(update.name).trim();

      if (!update.name || update.name.length > 100) {
        return res.status(400).json({
          message: "Invalid member name"
        });
      }
    }

    if (update.phone !== undefined) {
      update.phone = normalizePhone(update.phone);

      if (
        update.phone.length < 10 ||
        update.phone.length > 15
      ) {
        return res.status(400).json({
          message: "Invalid phone number"
        });
      }
    }

    if (update.email !== undefined) {
      update.email = String(update.email).trim().toLowerCase();
    }

    if (update.notes !== undefined) {
      update.notes = String(update.notes).slice(0, 500);
    }

    const member = await Member.findOneAndUpdate(
      {
        _id: req.params.id,
        gymId: req.user.gymId,
        isDeleted: { $ne: true }
      },
      { $set: update },
      {
        new: true,
        runValidators: true
      }
    ).populate("planId", "name durationDays pricePaise");

    if (!member) {
      return res.status(404).json({
        message: "Member not found"
      });
    }

    res.json({
      message: "Member updated successfully",
      member
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "Phone number already exists"
      });
    }

    next(error);
  }
});

// ==========================================
// ARCHIVE MEMBER
// DELETE /api/members/:id
// ==========================================

router.delete("/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid member ID"
      });
    }

    const member = await Member.findOneAndUpdate(
      {
        _id: req.params.id,
        gymId: req.user.gymId,
        isDeleted: { $ne: true }
      },
      {
        $set: {
          isDeleted: true,
          deletedAt: new Date()
        }
      },
      { new: true }
    );

    if (!member) {
      return res.status(404).json({
        message: "Member not found"
      });
    }

    res.json({
      message: "Member archived successfully"
    });

  } catch (error) {
    next(error);
  }
});

export default router;
