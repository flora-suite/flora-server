import { cors as honoCors } from "hono/cors";
import { env } from "../config";

export const cors = () => {
  return honoCors({
    origin: env.CORS_ORIGINS,
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "Range"],
    exposeHeaders: ["Content-Length", "Accept-Ranges", "Content-Range"],
    maxAge: 86400,
    credentials: true,
  });
};
