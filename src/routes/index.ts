import { Hono } from "hono";
import { authRoutes } from "./auth.routes";
import { layoutRoutes } from "./layout.routes";
import { orgRoutes } from "./orgs.routes";
import { deviceRoutes } from "./devices.routes";
import { agentRoutes } from "./agent.routes";
import { recordingRoutes } from "./recordings.routes";
import { deviceRegisterRoutes } from "./device-register.routes";
import { globalEventRoutes } from "./global-events.routes";

const routes = new Hono();

// Mount auth routes
routes.route("/auth", authRoutes);

// Mount layout routes
routes.route("/layouts", layoutRoutes);

// Mount organization routes
routes.route("/orgs", orgRoutes);

// Mount device routes (for frontend)
routes.route("/devices", deviceRoutes);

// Mount device registration routes (for flora-agent web registration flow)
routes.route("/device/register", deviceRegisterRoutes);

// Mount agent routes (for flora-agent)
routes.route("/agent", agentRoutes);

// Mount recording routes
routes.route("/recordings", recordingRoutes);

// Mount global event routes
routes.route("/events", globalEventRoutes);

// Health check
routes.get("/health", (c) => {
  return c.json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

export { routes };
