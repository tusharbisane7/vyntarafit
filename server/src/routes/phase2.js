
import { Router } from "express";
import mongoose from "mongoose";

import Member from "../models/Member.js";
import Plan from "../models/Plan.js";
import Payment from "../models/Payment.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.use(requireAuth);

const gymId = req => req.user.gymId;
const userId = req => req.user._id;

function validId(id) {
  return mongoose.isValidObjectId(id);
}

function addDays(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Send payment event to n8n.
// Notification failure must never undo a recorded payment.
async function notifyN8nPaymentCreated(member, payment) {
  if (!member || member.whatsappConsent !== true || !member.phone) {
    return;
  }

  const webhookUrl = process.env.N8N_PAYMENT_CREATED_WEBHOOK_URL;
  const webhookSecret = process.env.N8N_WEBHOOK_SECRET;

  if (!webhookUrl || !webhookSecret) {
    console.warn("Payment notification skipped: n8n configuration missing");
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
        event: "payment.created",
        gymId: String(member.gymId),
        memberId: String(member._id),
        memberName: member.name,
        phone: member.phone,
        whatsappConsent: true,
        paymentId: String(payment._id),
        amountPaise: payment.amountPaise,
        method: payment.method,
        note: payment.note || "",
        paymentDate: payment.createdAt || new Date()
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      console.error(
        "n8n payment notification failed:",
        response.status,
        await response.text()
      );
    } else {
      console.log("Payment notification sent to n8n");
    }
  } catch (error) {
    console.error("n8n payment notification error:", error.message);
  } finally {
    clearTimeout(timeout);
  }
}

// 1. Search and filter members
router.get("/members", async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    const filter = {
      gymId: gymId(req),
      isDeleted: { $ne: true }
    };

    if (req.query.q) {
      const q = escapeRegex(String(req.query.q).trim().slice(0, 80));

      filter.$or = [
        { name: { $regex: q, $options: "i" } },
        { phone: { $regex: q } },
        { memberCode: { $regex: q, $options: "i" } }
      ];
    }

    const now = new Date();

    if (req.query.status === "active") {
      filter.membershipStatus = "active";
      filter.expiryDate = { $gte: now };
    }

    if (req.query.status === "expired") {
      filter.expiryDate = { $lt: now };
    }

    if (req.query.status === "paused") {
      filter.membershipStatus = "paused";
    }

    const [members, total] = await Promise.all([
      Member.find(filter)
        .populate("planId", "name durationDays pricePaise")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),

      Member.countDocuments(filter)
    ]);

    res.json({
      members,
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    });
  } catch (error) {
    next(error);
  }
});

// 2. Edit member details
router.patch("/members/:id", async (req, res, next) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ message: "Invalid member ID" });
    }

    const allowedFields = ["name", "phone", "email", "notes"];
    const update = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        update[field] = req.body[field];
      }
    }

    if (!Object.keys(update).length) {
      return res.status(400).json({
        message: "No editable fields supplied"
      });
    }

    if (update.name !== undefined) {
      update.name = String(update.name).trim();

      if (update.name.length < 2 || update.name.length > 100) {
        return res.status(400).json({
          message: "Name must contain 2–100 characters"
        });
      }
    }

    if (update.phone !== undefined) {
      update.phone = String(update.phone).replace(/\D/g, "");

      if (update.phone.length < 10 || update.phone.length > 15) {
        return res.status(400).json({ message: "Invalid phone number" });
      }
    }

    if (update.email !== undefined) {
      update.email = String(update.email).trim().toLowerCase();
      if (update.email.length > 150) {
        return res.status(400).json({ message: "Email is too long" });
      }
    }

    if (update.notes !== undefined) {
      update.notes = String(update.notes).slice(0, 500);
    }

    const member = await Member.findOneAndUpdate(
      {
        _id: req.params.id,
        gymId: gymId(req),
        isDeleted: { $ne: true }
      },
      { $set: update },
      { new: true, runValidators: true }
    ).populate("planId", "name durationDays pricePaise");

    if (!member) {
      return res.status(404).json({ message: "Member not found" });
    }

    res.json({ message: "Member updated", member });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "This phone number is already registered"
      });
    }
    next(error);
  }
});

// 3. Archive member
router.delete("/members/:id", async (req, res, next) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ message: "Invalid member ID" });
    }

    const member = await Member.findOneAndUpdate(
      {
        _id: req.params.id,
        gymId: gymId(req),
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
      return res.status(404).json({ message: "Member not found" });
    }

    res.json({ message: "Member archived successfully" });
  } catch (error) {
    next(error);
  }
});

// 4. Record manual cash / UPI payment
router.post("/members/:id/payments", async (req, res, next) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ message: "Invalid member ID" });
    }

    const amountPaise = Number(req.body.amountPaise);
    const method = req.body.method;

    if (!Number.isSafeInteger(amountPaise) || amountPaise < 1) {
      return res.status(400).json({
        message: "Enter a valid payment amount in paise"
      });
    }

    if (!["cash", "upi", "other"].includes(method)) {
      return res.status(400).json({
        message: "Payment method must be cash, upi or other"
      });
    }

    const member = await Member.findOne({
      _id: req.params.id,
      gymId: gymId(req),
      isDeleted: { $ne: true }
    }).populate("planId", "name durationDays pricePaise");

    if (!member) {
      return res.status(404).json({ message: "Member not found" });
    }

    const membershipStartDate = member.startDate || member.createdAt;

    if (!membershipStartDate) {
      return res.status(400).json({
        message: "Member has no membership start date"
      });
    }

    const payment = await Payment.create({
      gymId: gymId(req),
      memberId: member._id,
      membershipStartDate,
      amountPaise,
      method,
      note: String(req.body.note || "").slice(0, 300),
      recordedBy: userId(req)
    });

    const totals = await Payment.aggregate([
      {
        $match: {
          gymId: new mongoose.Types.ObjectId(gymId(req)),
          memberId: member._id,
          status: "recorded",
          $or: [
            { membershipStartDate },
            {
              membershipStartDate: { $exists: false },
              createdAt: { $gte: membershipStartDate }
            }
          ]
        }
      },
      {
        $group: {
          _id: null,
          totalPaidPaise: { $sum: "$amountPaise" }
        }
      }
    ]);

    const totalPaidPaise = totals[0]?.totalPaidPaise || 0;
    const planPricePaise = Number(member.planId?.pricePaise || 0);

    member.paymentStatus =
      planPricePaise > 0 && totalPaidPaise >= planPricePaise
        ? "paid"
        : "pending";

    await member.save();

    // Fire notification after the payment is saved.
    void notifyN8nPaymentCreated(member, payment);

    res.status(201).json({
      message: "Payment recorded",
      payment,
      totalPaidPaise,
      planPricePaise,
      paymentStatus: member.paymentStatus
    });
  } catch (error) {
    next(error);
  }
});

// 5. Member payment history
router.get("/members/:id/payments", async (req, res, next) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ message: "Invalid member ID" });
    }

    const member = await Member.findOne({
      _id: req.params.id,
      gymId: gymId(req)
    });

    if (!member) {
      return res.status(404).json({ message: "Member not found" });
    }

    const payments = await Payment.find({
      gymId: gymId(req),
      memberId: member._id,
      status: "recorded"
    }).sort({ createdAt: -1 });

    res.json({ payments });
  } catch (error) {
    next(error);
  }
});

// 6. Renew membership
router.post("/members/:id/renew", async (req, res, next) => {
  const session = await mongoose.startSession();

  try {
    if (!validId(req.params.id) || !validId(req.body.planId)) {
      return res.status(400).json({
        message: "Invalid member or plan ID"
      });
    }

    const plan = await Plan.findOne({
      _id: req.body.planId,
      gymId: gymId(req),
      active: true
    });

    if (!plan) {
      return res.status(404).json({
        message: "Active plan not found"
      });
    }

    const durationDays = Number(plan.durationDays);

    if (
      !Number.isInteger(durationDays) ||
      durationDays < 1 ||
      durationDays > 3660
    ) {
      return res.status(400).json({ message: "Invalid plan duration" });
    }

    const paymentInput = req.body.payment;
    let renewedMemberId;
    let renewalPaymentId = null;

    await session.withTransaction(async () => {
      const member = await Member.findOne({
        _id: req.params.id,
        gymId: gymId(req),
        isDeleted: { $ne: true }
      }).session(session);

      if (!member) {
        throw Object.assign(new Error("Member not found"), {
          status: 404
        });
      }

      if (member.membershipStatus === "paused") {
        throw Object.assign(
          new Error("Unpause membership before renewal"),
          { status: 400 }
        );
      }

      const now = new Date();

      const renewalStart =
        member.expiryDate && member.expiryDate > now
          ? new Date(member.expiryDate)
          : now;

      const newExpiry = addDays(renewalStart, durationDays);

      member.membershipHistory.push({
        planId: plan._id,
        startDate: renewalStart,
        expiryDate: newExpiry,
        renewedAt: now
      });

      member.planId = plan._id;
      member.startDate = renewalStart;
      member.expiryDate = newExpiry;
      member.membershipStatus = "active";

      if (paymentInput) {
        const amountPaise = Number(paymentInput.amountPaise);
        const method = paymentInput.method;

        if (
          !Number.isSafeInteger(amountPaise) ||
          amountPaise < 1 ||
          !["cash", "upi", "other"].includes(method)
        ) {
          throw Object.assign(
            new Error("Invalid renewal payment details"),
            { status: 400 }
          );
        }

        const createdPayments = await Payment.create(
          [{
            gymId: gymId(req),
            memberId: member._id,
            membershipStartDate: renewalStart,
            amountPaise,
            method,
            note: String(
              paymentInput.note || "Membership renewal"
            ).slice(0, 300),
            recordedBy: userId(req)
          }],
          { session }
        );

        renewalPaymentId = createdPayments[0]._id;

        const planPricePaise = Number(plan.pricePaise || 0);

        member.paymentStatus =
          planPricePaise > 0 && amountPaise >= planPricePaise
            ? "paid"
            : "pending";
      } else {
        member.paymentStatus = "pending";
      }

      await member.save({ session });
      renewedMemberId = member._id;
    });

    const member = await Member.findOne({
      _id: renewedMemberId,
      gymId: gymId(req)
    }).populate("planId", "name durationDays pricePaise");

    // Notify n8n only after the transaction has committed.
    if (renewalPaymentId) {
      const renewalPayment = await Payment.findById(renewalPaymentId);

      if (renewalPayment) {
        void notifyN8nPaymentCreated(member, renewalPayment);
      }
    }

    res.json({
      message: "Membership renewed successfully",
      member
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    next(error);
  } finally {
    await session.endSession();
  }
});

// 7. Dashboard analytics
router.get("/dashboard", async (req, res, next) => {
  try {
    const now = new Date();
    const threeDaysLater = new Date(
      now.getTime() + 3 * 24 * 60 * 60 * 1000
    );

    const base = {
      gymId: gymId(req),
      isDeleted: { $ne: true }
    };

    const [
      totalMembers,
      activeMembers,
      expiredMembers,
      pausedMembers,
      expiringSoon,
      revenue
    ] = await Promise.all([
      Member.countDocuments(base),

      Member.countDocuments({
        ...base,
        membershipStatus: "active",
        expiryDate: { $gte: now }
      }),

      Member.countDocuments({
        ...base,
        expiryDate: { $lt: now }
      }),

      Member.countDocuments({
        ...base,
        membershipStatus: "paused"
      }),

      Member.countDocuments({
        ...base,
        membershipStatus: "active",
        expiryDate: { $gte: now, $lte: threeDaysLater }
      }),

      Payment.aggregate([
        {
          $match: {
            gymId: new mongoose.Types.ObjectId(gymId(req)),
            status: "recorded"
          }
        },
        {
          $group: {
            _id: null,
            totalPaise: { $sum: "$amountPaise" },
            paymentCount: { $sum: 1 }
          }
        }
      ])
    ]);

    res.json({
      totalMembers,
      activeMembers,
      expiredMembers,
      pausedMembers,
      expiringSoon,
      revenuePaise: revenue[0]?.totalPaise || 0,
      paymentCount: revenue[0]?.paymentCount || 0
    });
  } catch (error) {
    next(error);
  }
});

export default router;
