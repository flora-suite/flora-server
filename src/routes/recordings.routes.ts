import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { recordingService, deviceService } from "../services";
import { validateDownloadToken } from "../services/recording.service";
import { auth } from "../middleware";
import {
  initMultipartUploadSchema,
  completeMultipartUploadSchema,
  recordingListQuerySchema,
} from "../types";
import type { MiddlewareHandler } from "hono";
// Device type is available via ContextVariableMap in middleware/auth.ts

const recordingRoutes = new Hono();

// ===== Device Token Authentication Middleware =====

/**
 * Middleware to authenticate agent using device token
 */
const deviceTokenAuth: MiddlewareHandler = async (c, next) => {
  const authHeader = c.req.header("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return c.json({ error: { code: "UNAUTHORIZED", message: "Missing device token" } }, 401);
  }

  const token = authHeader.slice(7);
  const device = await deviceService.getDeviceByToken(token);

  if (!device) {
    return c.json({ error: { code: "UNAUTHORIZED", message: "Invalid device token" } }, 401);
  }

  c.set("device", device);
  await next();
};

// ===== Agent Routes (require device token) =====

/**
 * GET /api/recordings/agent/config
 * Get agent upload configuration
 */
recordingRoutes.get("/agent/config", deviceTokenAuth, (c) => {
  const config = recordingService.getAgentConfig();
  return c.json({ data: config });
});

/**
 * POST /api/recordings/upload
 * Simple upload for small files (< chunk size)
 */
recordingRoutes.post("/upload", deviceTokenAuth, async (c) => {
  const device = c.get("device");
  const filename = c.req.header("X-Filename");

  if (!filename) {
    return c.json(
      { error: { code: "INVALID_REQUEST", message: "X-Filename header is required" } },
      400
    );
  }

  const body = await c.req.arrayBuffer();
  const data = new Uint8Array(body);
  const checksum = c.req.header("X-Checksum");

  const result = await recordingService.simpleUpload(
    device.id,
    device.userId,
    filename,
    data,
    checksum
  );

  return c.json({ data: result }, 201);
});

/**
 * POST /api/recordings/upload/multipart
 * Initialize multipart upload
 */
recordingRoutes.post(
  "/upload/multipart",
  deviceTokenAuth,
  zValidator("json", initMultipartUploadSchema),
  async (c) => {
    const device = c.get("device");
    const input = c.req.valid("json");

    const result = await recordingService.initMultipartUpload(
      device.id,
      device.userId,
      input
    );

    return c.json({ data: result });
  }
);

/**
 * PUT /api/recordings/upload/multipart/:uploadId/chunks/:index
 * Upload a chunk
 */
recordingRoutes.put(
  "/upload/multipart/:uploadId/chunks/:index",
  deviceTokenAuth,
  async (c) => {
    const device = c.get("device");
    const uploadId = c.req.param("uploadId");
    const index = parseInt(c.req.param("index"), 10);

    if (isNaN(index) || index < 0) {
      return c.json(
        { error: { code: "INVALID_REQUEST", message: "Invalid chunk index" } },
        400
      );
    }

    const body = await c.req.arrayBuffer();
    const data = new Uint8Array(body);

    const result = await recordingService.uploadChunk(
      uploadId,
      device.id,
      index,
      data
    );

    return c.json({ data: result });
  }
);

/**
 * POST /api/recordings/upload/multipart/:uploadId/complete
 * Complete multipart upload
 */
recordingRoutes.post(
  "/upload/multipart/:uploadId/complete",
  deviceTokenAuth,
  zValidator("json", completeMultipartUploadSchema),
  async (c) => {
    const device = c.get("device");
    const uploadId = c.req.param("uploadId");
    const input = c.req.valid("json");

    const result = await recordingService.completeMultipartUpload(
      uploadId,
      device.id,
      input
    );

    return c.json({ data: result });
  }
);

/**
 * GET /api/recordings/upload/multipart/:uploadId/status
 * Get upload status (for resume)
 */
recordingRoutes.get(
  "/upload/multipart/:uploadId/status",
  deviceTokenAuth,
  async (c) => {
    const device = c.get("device");
    const uploadId = c.req.param("uploadId");

    const result = await recordingService.getUploadStatus(uploadId, device.id);
    return c.json({ data: result });
  }
);

/**
 * DELETE /api/recordings/upload/multipart/:uploadId
 * Abort multipart upload
 */
recordingRoutes.delete(
  "/upload/multipart/:uploadId",
  deviceTokenAuth,
  async (c) => {
    const device = c.get("device");
    const uploadId = c.req.param("uploadId");

    await recordingService.abortMultipartUpload(uploadId, device.id);
    return c.body(null, 204);
  }
);

// ===== User Routes (require user authentication) =====

/**
 * GET /api/recordings
 * List recordings for the current user
 */
recordingRoutes.get(
  "/",
  auth(),
  zValidator("query", recordingListQuerySchema),
  async (c) => {
    const user = c.get("user");
    const query = c.req.valid("query");

    const result = await recordingService.getRecordings(user.sub, {
      orgId: query.orgId,
      deviceId: query.deviceId,
      startTime: query.startTime ? new Date(query.startTime) : undefined,
      endTime: query.endTime ? new Date(query.endTime) : undefined,
      page: query.page,
      pageSize: query.pageSize,
    });

    return c.json(result);
  }
);

/**
 * GET /api/recordings/:id
 * Get a specific recording
 */
recordingRoutes.get("/:id", auth(), async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");

  const recording = await recordingService.getRecording(id, user.sub);
  return c.json(recording);
});

/**
 * DELETE /api/recordings/:id
 * Delete a recording
 */
recordingRoutes.delete("/:id", auth(), async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");

  const deleted = await recordingService.deleteRecording(id, user.sub);
  return c.json({ deleted });
});

/**
 * POST /api/recordings/user-upload
 * Upload a recording file (for web/desktop clients)
 */
recordingRoutes.post("/user-upload", auth(), async (c) => {
  const user = c.get("user");
  const contentType = c.req.header("Content-Type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    // Handle multipart form data
    const formData = await c.req.formData();
    const file = formData.get("file");
    const deviceId = formData.get("deviceId");
    const orgId = formData.get("orgId");

    if (!file || !(file instanceof File)) {
      return c.json(
        { error: { code: "INVALID_REQUEST", message: "File is required" } },
        400
      );
    }

    const data = new Uint8Array(await file.arrayBuffer());
    const result = await recordingService.userUpload(
      user.sub,
      file.name,
      data,
      typeof deviceId === "string" ? deviceId : undefined,
      typeof orgId === "string" ? orgId : undefined
    );

    return c.json(result, 201);
  } else {
    // Handle binary upload with X-Filename header
    const filename = c.req.header("X-Filename");
    const deviceId = c.req.header("X-Device-Id");
    const orgId = c.req.header("X-Org-Id");

    if (!filename) {
      return c.json(
        { error: { code: "INVALID_REQUEST", message: "X-Filename header is required" } },
        400
      );
    }

    const body = await c.req.arrayBuffer();
    const data = new Uint8Array(body);

    const result = await recordingService.userUpload(
      user.sub,
      filename,
      data,
      deviceId,
      orgId
    );

    return c.json(result, 201);
  }
});

/**
 * GET /api/recordings/:id/download
 * Download a recording file
 */
recordingRoutes.get("/:id/download", auth(), async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");

  const { data, filename, contentType } = await recordingService.downloadRecording(id, user.sub);

  return new Response(data, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${encodeURIComponent(filename)}"`,
      "Content-Length": data.length.toString(),
    },
  });
});

/**
 * GET /api/recordings/:id/download/:filename
 * Download a recording file with filename in URL (for remote file player)
 * The filename parameter helps the client detect the file type from the URL
 */
recordingRoutes.get("/:id/download/:filename", auth(), async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");

  const { data, filename, contentType } = await recordingService.downloadRecording(id, user.sub);

  return new Response(data, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${encodeURIComponent(filename)}"`,
      "Content-Length": data.length.toString(),
    },
  });
});

/**
 * GET /api/recordings/stream/:token/:filename
 * Stream a recording file with token-based authentication (supports Range requests)
 * This endpoint is used by the remote file player and doesn't require Authorization header
 */
recordingRoutes.get("/stream/:token/:filename", async (c) => {
  const token = c.req.param("token");

  // Validate the download token
  const tokenData = validateDownloadToken(token);
  if (!tokenData) {
    return c.json({ error: { code: "UNAUTHORIZED", message: "Invalid or expired download token" } }, 401);
  }

  const { recordingId, userId } = tokenData;

  // Get recording data
  const { data, filename, contentType } = await recordingService.downloadRecording(recordingId, userId);

  // Check for Range header
  const rangeHeader = c.req.header("Range");
  const totalSize = data.length;

  if (rangeHeader) {
    // Parse Range header (e.g., "bytes=0-1023")
    const match = rangeHeader.match(/bytes=(\d+)-(\d*)/);
    if (match) {
      const start = parseInt(match[1]!, 10);
      const end = match[2] ? parseInt(match[2], 10) : totalSize - 1;

      // Validate range
      if (start >= totalSize || end >= totalSize || start > end) {
        return new Response(null, {
          status: 416,
          headers: {
            "Content-Range": `bytes */${totalSize}`,
          },
        });
      }

      // Return partial content
      const chunk = data.slice(start, end + 1);
      return new Response(chunk, {
        status: 206,
        headers: {
          "Content-Type": contentType,
          "Content-Length": chunk.length.toString(),
          "Content-Range": `bytes ${start}-${end}/${totalSize}`,
          "Accept-Ranges": "bytes",
          "Content-Disposition": `inline; filename="${encodeURIComponent(filename)}"`,
        },
      });
    }
  }

  // Return full file
  return new Response(data, {
    headers: {
      "Content-Type": contentType,
      "Content-Length": totalSize.toString(),
      "Accept-Ranges": "bytes",
      "Content-Disposition": `inline; filename="${encodeURIComponent(filename)}"`,
    },
  });
});

/**
 * GET /api/recordings/:id/download-url
 * Get a download URL for a recording
 */
recordingRoutes.get("/:id/download-url", auth(), async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");

  const url = await recordingService.getDownloadUrl(id, user.sub);
  return c.json({ url });
});

export { recordingRoutes };
