
import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { setServers } from "node:dns";

import { connectDB } from "./config/db.js";
import authRoutes from "./routes/auth.js";
import planRoutes from "./routes/plans.js";
import memberRoutes from "./routes/members.js";
import phase2Routes from "./routes/phase2.js";
import automationRoutes from "./routes/automation.js";


// Configure DNS servers for Node.js DNS resolve operations
setServers(["8.8.8.8", "8.8.4.4"]);

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN?.split(",") || "http://localhost:5173"
  })
);

app.use(express.json({ limit: "100kb" }));

app.get("/api/health", (_req, res) =>
  res.json({
    status: "ok",
    service: "vyntarafit-api"
  })
);

app.use(
  "/api/auth",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100
  }),
  authRoutes
);
app.use("/api/automation", automationRoutes);
app.use("/api/plans", planRoutes);
app.use("/api/members", memberRoutes);
app.use("/api/phase2", phase2Routes);
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({
    message: "Unexpected server error"
  });
});

const port = Number(process.env.PORT || 4000);

connectDB()
  .then(() => {
    app.listen(port, () =>
      console.log(`Vyntarafit API listening on ${port}`)
    );
  })
  .catch(error => {
    console.error("Startup failed:", error.message);
    process.exit(1);
  });
