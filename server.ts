import express from "express";
import path from "path";
import { checkSupabaseConnection, isSupabaseConfigured } from "./src/lib/supabase-service.ts";
import {
  attachPendingWait,
  db,
  ensureDbSynced,
  exportDbBackup,
  nowIso,
  purgeExpired,
  saveDocument,
} from "./server/db/store.ts";
import { audit, fail, readToken, requireAuth } from "./server/middleware/auth.ts";
import { registerAuthedAccountRoutes, registerPublicAuthRoutes } from "./server/routes/auth.ts";
import { registerCourseRoutes } from "./server/routes/courses.ts";
import { registerAssignmentRoutes } from "./server/routes/assignments.ts";
import { registerSubmissionAndChatRoutes } from "./server/routes/submissions.ts";
import { registerLabRoutes } from "./server/routes/lab.ts";
import { registerTraceMateRoutes } from "./server/routes/tracemate.ts";
import { registerIntegrationRoutes } from "./server/routes/integrations.ts";
import { registerAdminRoutes } from "./server/routes/admin.ts";
import {
  registerAuthedBillingAndAdminLeadRoutes,
  registerPublicLeadAndWebhookRoutes,
} from "./server/routes/leadsBilling.ts";

process.on("unhandledRejection", (reason: any) => {
  console.warn("[Server] Unhandled rejection ignored:", reason?.message || reason);
});

const app = express();
app.use(express.json({ limit: "12mb" }));

// Persistence flush + Vercel Serverless Multi-Instance Supabase TTL sync
app.use("/api", attachPendingWait);
app.use("/api", ensureDbSynced);

// Automated Daily Backup Cron (02:00 ICT via Vercel Cron or Admin trigger)
app.get("/api/cron/backup", async (req, res) => {
  const authHeader = String(req.headers.authorization || "");
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const cronSecret = process.env.CRON_SECRET?.trim() || "";

  const matchesCronSecret = Boolean(cronSecret && bearer && bearer === cronSecret);
  const uidVal = bearer && !matchesCronSecret ? readToken(bearer) : null;
  const adminUser = uidVal ? db.users.find((u: any) => u.id === uidVal && u.role === "admin" && u.active !== false) : null;
  const allowDevLocal = !cronSecret && (process.env.AI_MOCK === "1" || process.env.NODE_ENV !== "production");

  if (!matchesCronSecret && !adminUser && !allowDevLocal) {
    return fail(res, 401, "Không có quyền thực thi tác vụ sao lưu định kỳ (CRON_SECRET).");
  }

  try {
    const purged = purgeExpired(Number(db.settings?.retention_days) || 0);
    const snapshot = exportDbBackup();
    const meta = {
      snapshot_at: snapshot.exported_at,
      purged_expired_logs: purged,
      counts: snapshot.counts,
    };
    await saveDocument("settings", "last_backup_meta", meta);
    audit(
      adminUser || { id: "vercel_cron", name: "Vercel Cron", organization_id: "org_demo_uni" },
      "system.cron_backup",
      "Sao lưu tự động 02:00 ICT",
      `${snapshot.counts.users} users · ${snapshot.counts.submissions} submissions`
    );
    res.json({
      success: true,
      ok: true,
      data: {
        ...meta,
        snapshot,
      },
    });
  } catch (err: any) {
    const errMsg = String(err?.message || err || "Unknown backup error");
    console.error("[Cron Backup] Error:", errMsg);
    const alertUrl = process.env.ALERT_WEBHOOK_URL?.trim();
    if (alertUrl) {
      fetch(alertUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: "cron.backup.failed", error: errMsg, at: nowIso() }),
      }).catch(() => {});
    }
    res.status(500).json({ success: false, message: `Sao lưu thất bại: ${errMsg}` });
  }
});

// Public routes (health, public profile, login, register, OAuth, forgot/reset password, leads, billing webhook)
registerPublicAuthRoutes(app);
registerPublicLeadAndWebhookRoutes(app);

// All remaining /api routes require valid signed token
app.use("/api", requireAuth);
registerAuthedAccountRoutes(app);
registerAuthedBillingAndAdminLeadRoutes(app);
registerCourseRoutes(app);
registerAssignmentRoutes(app);
registerSubmissionAndChatRoutes(app);
registerLabRoutes(app);
registerTraceMateRoutes(app);
registerIntegrationRoutes(app);
registerAdminRoutes(app);

app.use("/api", (_req, res) => fail(res, 404, "API không tồn tại."));

async function startServer() {
  if (isSupabaseConfigured()) {
    checkSupabaseConnection()
      .then((res) => console.log(res.connected ? `[Supabase] Connected to ${res.url}` : `[Supabase] Note: ${res.error}`))
      .catch((e) => console.warn("[Supabase] Check warning:", e.message));
  } else {
    console.log("[Supabase] Not configured yet. Running with in-memory multi-tenant store.");
  }

  const PORT = Number(process.env.PORT) || 3000;
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: "spa" });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res, next) => {
      if (req.path === "/api" || req.path.startsWith("/api/")) return next();
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Bind dual-stack default interface so both http://localhost:PORT and http://127.0.0.1:PORT resolve on Windows
  app.listen(PORT, () => {
    console.log(`[TraceEdu Server] Running cleanly on http://localhost:${PORT} (127.0.0.1:${PORT})`);
    const sweep = () => {
      try {
        const n = purgeExpired(Number(db.settings.retention_days) || 0);
        if (n) console.log(`[Privacy] Retention: deleted ${n} expired log(s).`);
      } catch {}
    };
    sweep();
    setInterval(sweep, 24 * 3600 * 1000).unref?.();
  });
}

if (!process.env.VERCEL) {
  startServer();
}

export default app;
export { app };
