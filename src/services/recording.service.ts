import { recordingRepository, deviceRepository } from "../repositories";
import type { RecordingWithDevice } from "../repositories/recording.repository";
import { storageService } from "./storage.service";
import { AppError } from "../middleware";
import { generateId, extractRecordingMetadata } from "../utils";
import { env } from "../config";
import type {
  Recording,
  UploadSession,
  UploadedChunk,
  RecordingMetadata,
} from "../db/schema";

// ===== Download Token Management =====

interface DownloadTokenData {
  recordingId: string;
  userId: string;
  expiresAt: number;
}

// In-memory storage for download tokens (in production, use Redis or similar)
const downloadTokens = new Map<string, DownloadTokenData>();

// Clean up expired tokens periodically
setInterval(() => {
  const now = Date.now();
  for (const [token, data] of downloadTokens) {
    if (data.expiresAt < now) {
      downloadTokens.delete(token);
    }
  }
}, 60 * 1000); // Clean up every minute

/**
 * Validate a download token and return recording info
 */
export function validateDownloadToken(token: string): { recordingId: string; userId: string } | undefined {
  const data = downloadTokens.get(token);
  if (!data) {
    return undefined;
  }

  if (data.expiresAt < Date.now()) {
    downloadTokens.delete(token);
    return undefined;
  }

  return { recordingId: data.recordingId, userId: data.userId };
}

// ===== Types =====

export interface InitUploadInput {
  filename: string;
  size: number;
  checksum: string;
  fileType: "mcap" | "bag" | "db3";
  metadata?: RecordingMetadata;
}

export interface InitUploadResponse {
  uploadId: string;
  chunkSize: number;
  totalChunks: number;
}

export interface UploadChunkResponse {
  etag: string;
  index: number;
}

export interface CompleteUploadInput {
  parts: { index: number; etag: string }[];
}

export interface CompleteUploadResponse {
  recordingId: string;
  url: string;
  size: number;
  createdAt: string;
}

export interface UploadStatusResponse {
  uploadId: string;
  filename: string;
  size: number;
  chunkSize: number;
  totalChunks: number;
  uploadedChunks: number[];
  createdAt: string;
  expiresAt: string;
}

export interface SimpleUploadResponse {
  recordingId: string;
  url: string;
  size: number;
  createdAt: string;
}

export interface AgentConfigResponse {
  uploadChunkSize: number;
  maxConcurrentUploads: number;
  heartbeatInterval: number;
  allowedFileTypes: string[];
  maxFileSize: number;
}

export interface RecordingResponse {
  id: string;
  deviceId: string | null;
  deviceName: string | null;
  name: string;
  format: "mcap" | "bag" | "db3";
  size: number;
  status: "uploading" | "processing" | "ready" | "error";
  duration: number | null;
  startTime: string | null;
  endTime: string | null;
  topicCount: number | null;
  storageUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

// ===== Helpers =====

function toRecordingResponse(recording: RecordingWithDevice): RecordingResponse {
  return {
    id: recording.id,
    deviceId: recording.deviceId,
    deviceName: recording.deviceName,
    name: recording.name,
    format: recording.format,
    size: recording.size,
    status: recording.status,
    duration: recording.duration,
    startTime: recording.startTime?.toISOString() ?? null,
    endTime: recording.endTime?.toISOString() ?? null,
    topicCount: recording.topicCount,
    storageUrl: recording.storageUrl,
    createdAt: recording.createdAt.toISOString(),
    updatedAt: recording.updatedAt.toISOString(),
  };
}

function normalizeSha256(checksum: string): string {
  return checksum.toLowerCase().replace(/^sha256:/, "");
}

async function verifyChecksum(key: string, expectedChecksum: string): Promise<boolean> {
  const data = await storageService.download(key);
  const hasher = new Bun.CryptoHasher("sha256");
  hasher.update(data);
  return hasher.digest("hex") === normalizeSha256(expectedChecksum);
}

// ===== Service =====

export const recordingService = {
  /**
   * Get agent configuration
   */
  getAgentConfig(): AgentConfigResponse {
    return {
      uploadChunkSize: env.UPLOAD_CHUNK_SIZE,
      maxConcurrentUploads: env.UPLOAD_MAX_CONCURRENT,
      heartbeatInterval: 30, // seconds
      allowedFileTypes: [".mcap", ".bag", ".db3"],
      maxFileSize: env.UPLOAD_MAX_FILE_SIZE,
    };
  },

  /**
   * Initialize multipart upload
   */
  async initMultipartUpload(
    deviceId: string,
    userId: string,
    input: InitUploadInput
  ): Promise<InitUploadResponse> {
    // Validate file size
    if (input.size > env.UPLOAD_MAX_FILE_SIZE) {
      throw new AppError(
        "FILE_TOO_LARGE",
        `File size exceeds maximum allowed (${env.UPLOAD_MAX_FILE_SIZE} bytes)`,
        413
      );
    }

    // Validate file type
    const allowedTypes = ["mcap", "bag", "db3"];
    if (!allowedTypes.includes(input.fileType)) {
      throw new AppError(
        "INVALID_FILE_TYPE",
        `File type '${input.fileType}' is not allowed`,
        400
      );
    }

    // Generate storage key
    const storageKey = storageService.generateKey(deviceId, input.filename);

    // Initialize storage upload
    const { uploadId: storageUploadId, key } =
      await storageService.initMultipartUpload(storageKey);

    // Calculate chunks
    const chunkSize = env.UPLOAD_CHUNK_SIZE;
    const totalChunks = Math.ceil(input.size / chunkSize);

    // Calculate expiry
    const expiresAt = new Date(
      Date.now() + env.UPLOAD_SESSION_EXPIRY_HOURS * 60 * 60 * 1000
    );

    // Create upload session
    const sessionId = generateId();
    await recordingRepository.createSession({
      id: sessionId,
      deviceId,
      userId,
      filename: input.filename,
      size: input.size,
      checksum: input.checksum,
      fileType: input.fileType,
      chunkSize,
      totalChunks,
      metadata: input.metadata,
      s3UploadId: storageUploadId,
      s3Key: key,
      status: "pending",
      expiresAt,
    });

    return {
      uploadId: sessionId,
      chunkSize,
      totalChunks,
    };
  },

  /**
   * Upload a chunk
   */
  async uploadChunk(
    uploadId: string,
    deviceId: string,
    chunkIndex: number,
    data: Uint8Array
  ): Promise<UploadChunkResponse> {
    // Get session
    const session = await recordingRepository.findSessionByIdAndDeviceId(
      uploadId,
      deviceId
    );

    if (!session) {
      throw new AppError("UPLOAD_NOT_FOUND", "Upload session not found", 404);
    }

    if (session.status === "completed" || session.status === "aborted") {
      throw new AppError(
        "UPLOAD_INVALID_STATE",
        `Upload session is ${session.status}`,
        400
      );
    }

    if (new Date() > session.expiresAt) {
      throw new AppError("UPLOAD_EXPIRED", "Upload session has expired", 410);
    }

    if (chunkIndex < 0 || chunkIndex >= session.totalChunks) {
      throw new AppError(
        "INVALID_CHUNK_INDEX",
        `Chunk index must be between 0 and ${session.totalChunks - 1}`,
        400
      );
    }

    // Upload chunk to storage
    const { etag } = await storageService.uploadPart(
      session.s3Key!,
      session.s3UploadId!,
      chunkIndex,
      data
    );

    // Record chunk as uploaded
    const chunk: UploadedChunk = {
      index: chunkIndex,
      etag,
      uploadedAt: new Date().toISOString(),
    };

    await recordingRepository.addUploadedChunk(uploadId, chunk);

    return {
      etag,
      index: chunkIndex,
    };
  },

  /**
   * Complete multipart upload
   */
  async completeMultipartUpload(
    uploadId: string,
    deviceId: string,
    input: CompleteUploadInput
  ): Promise<CompleteUploadResponse> {
    const session = await recordingRepository.findSessionByIdAndDeviceId(
      uploadId,
      deviceId
    );

    if (!session) {
      throw new AppError("UPLOAD_NOT_FOUND", "Upload session not found", 404);
    }

    if (session.status === "completed") {
      throw new AppError("UPLOAD_ALREADY_COMPLETED", "Upload already completed", 400);
    }

    if (session.status === "aborted") {
      throw new AppError("UPLOAD_ABORTED", "Upload was aborted", 400);
    }

    if (new Date() > session.expiresAt) {
      throw new AppError("UPLOAD_EXPIRED", "Upload session has expired", 410);
    }

    // Verify all chunks are uploaded
    const uploadedIndices = new Set(
      (session.uploadedChunks ?? []).map((c) => c.index)
    );
    const missingChunks: number[] = [];

    for (let i = 0; i < session.totalChunks; i++) {
      if (!uploadedIndices.has(i)) {
        missingChunks.push(i);
      }
    }

    if (missingChunks.length > 0) {
      throw new AppError(
        "MISSING_CHUNKS",
        `Missing chunks: ${missingChunks.join(", ")}`,
        400
      );
    }

    const uploadedChunks = new Map(
      (session.uploadedChunks ?? []).map((chunk) => [chunk.index, chunk.etag])
    );
    if (
      input.parts.length !== session.totalChunks ||
      new Set(input.parts.map((part) => part.index)).size !== input.parts.length ||
      input.parts.some((part) => uploadedChunks.get(part.index) !== part.etag)
    ) {
      throw new AppError(
        "INVALID_UPLOAD_PARTS",
        "Upload parts do not match the uploaded chunks",
        400
      );
    }

    // Mark session as completing
    await recordingRepository.updateSession(uploadId, { status: "completing" });

    try {
      // Complete storage upload
      const parts = input.parts.map((p) => ({
        partNumber: p.index,
        etag: p.etag,
      }));

      const result = await storageService.completeMultipartUpload(
        session.s3Key!,
        session.s3UploadId!,
        parts
      );

      if (!(await verifyChecksum(result.key, session.checksum))) {
        await storageService.delete(result.key);
        await recordingRepository.updateSession(uploadId, { status: "aborted" });
        throw new AppError("CHECKSUM_MISMATCH", "Uploaded file checksum does not match", 400);
      }

      // Create recording record
      const recordingId = generateId();
      const recording = await recordingRepository.create({
        id: recordingId,
        deviceId: session.deviceId,
        userId: session.userId,
        name: session.filename,
        format: session.fileType as "mcap" | "bag" | "db3",
        size: session.size,
        checksum: session.checksum,
        status: "processing", // Will be updated after processing
        storagePath: result.key,
        storageUrl: result.location,
        // Metadata from session
        duration: session.metadata?.duration,
        messageCount: session.metadata?.messageCount,
        topicCount: session.metadata?.topics?.length,
        topics: session.metadata?.topics,
        startTime: session.metadata?.startTime
          ? new Date(session.metadata.startTime)
          : undefined,
        endTime: session.metadata?.endTime
          ? new Date(session.metadata.endTime)
          : undefined,
      });

      // Mark session as completed
      await recordingRepository.updateSession(uploadId, { status: "completed" });

      // Mark recording as ready (in production, this would be after processing)
      await recordingRepository.update(recordingId, { status: "ready" });

      return {
        recordingId: recording.id,
        url: result.location,
        size: recording.size,
        createdAt: recording.createdAt.toISOString(),
      };
    } catch (error) {
      // Keep checksum failures aborted so they cannot later be completed as valid files.
      if (!(error instanceof AppError && error.code === "CHECKSUM_MISMATCH")) {
        await recordingRepository.updateSession(uploadId, { status: "uploading" });
      }
      throw error;
    }
  },

  /**
   * Get upload status
   */
  async getUploadStatus(
    uploadId: string,
    deviceId: string
  ): Promise<UploadStatusResponse> {
    const session = await recordingRepository.findSessionByIdAndDeviceId(
      uploadId,
      deviceId
    );

    if (!session) {
      throw new AppError("UPLOAD_NOT_FOUND", "Upload session not found", 404);
    }

    return {
      uploadId: session.id,
      filename: session.filename,
      size: session.size,
      chunkSize: session.chunkSize,
      totalChunks: session.totalChunks,
      uploadedChunks: (session.uploadedChunks ?? []).map((c) => c.index),
      createdAt: session.createdAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
    };
  },

  /**
   * Abort multipart upload
   */
  async abortMultipartUpload(uploadId: string, deviceId: string): Promise<void> {
    const session = await recordingRepository.findSessionByIdAndDeviceId(
      uploadId,
      deviceId
    );

    if (!session) {
      throw new AppError("UPLOAD_NOT_FOUND", "Upload session not found", 404);
    }

    if (session.status === "completed") {
      throw new AppError(
        "UPLOAD_ALREADY_COMPLETED",
        "Cannot abort completed upload",
        400
      );
    }

    // Clean up storage
    await storageService.abortMultipartUpload(
      session.s3Key!,
      session.s3UploadId!,
      session.totalChunks
    );

    // Mark as aborted
    await recordingRepository.updateSession(uploadId, { status: "aborted" });
  },

  /**
   * Simple upload for small files
   */
  async simpleUpload(
    deviceId: string,
    userId: string,
    filename: string,
    data: Uint8Array,
    checksum?: string
  ): Promise<SimpleUploadResponse> {
    // Validate file size
    if (data.length > env.UPLOAD_CHUNK_SIZE) {
      throw new AppError(
        "FILE_TOO_LARGE",
        `File too large for simple upload. Use multipart upload for files > ${env.UPLOAD_CHUNK_SIZE} bytes`,
        413
      );
    }

    // Determine file type from extension
    const ext = filename.split(".").pop()?.toLowerCase();
    const allowedTypes = ["mcap", "bag", "db3"];
    if (!ext || !allowedTypes.includes(ext)) {
      throw new AppError(
        "INVALID_FILE_TYPE",
        `File type must be one of: ${allowedTypes.join(", ")}`,
        400
      );
    }

    // Generate storage key and upload
    const storageKey = storageService.generateKey(deviceId, filename);
    const url = await storageService.upload(storageKey, data);

    // Create recording record
    const recordingId = generateId();
    const recording = await recordingRepository.create({
      id: recordingId,
      deviceId,
      userId,
      name: filename,
      format: ext as "mcap" | "bag" | "db3",
      size: data.length,
      checksum,
      status: "ready",
      storagePath: storageKey,
      storageUrl: url,
    });

    return {
      recordingId: recording.id,
      url,
      size: recording.size,
      createdAt: recording.createdAt.toISOString(),
    };
  },

  /**
   * Get recordings for a device
   */
  async getRecordings(
    userId: string,
    options: {
      orgId?: string;
      deviceId?: string;
      startTime?: Date;
      endTime?: Date;
      page?: number;
      pageSize?: number;
    } = {}
  ) {
    const { orgId, deviceId, startTime, endTime, page = 1, pageSize = 20 } = options;
    const result = await recordingRepository.findAll({
      userId,
      orgId,
      deviceId,
      startTime,
      endTime,
      page,
      pageSize,
    });

    return {
      data: result.data.map(toRecordingResponse),
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
    };
  },

  /**
   * Get a specific recording
   */
  async getRecording(id: string, userId: string): Promise<RecordingResponse> {
    const recording = await recordingRepository.findByIdAndUserId(id, userId);
    if (!recording) {
      throw new AppError("RECORDING_NOT_FOUND", "Recording not found", 404);
    }
    return toRecordingResponse(recording);
  },

  /**
   * Delete a recording
   */
  async deleteRecording(id: string, userId: string): Promise<boolean> {
    const recording = await recordingRepository.findByIdAndUserId(id, userId);
    if (!recording) {
      throw new AppError("RECORDING_NOT_FOUND", "Recording not found", 404);
    }

    // Delete from storage
    if (recording.storagePath) {
      try {
        await storageService.delete(recording.storagePath);
      } catch {
        // Log but continue with database deletion
        console.warn(`Failed to delete storage file: ${recording.storagePath}`);
      }
    }

    return recordingRepository.delete(id, userId);
  },

  /**
   * User upload - for web/desktop clients uploading files
   */
  async userUpload(
    userId: string,
    filename: string,
    data: Uint8Array,
    deviceId?: string,
    orgId?: string
  ): Promise<RecordingResponse> {
    // Validate file size
    if (data.length > env.UPLOAD_MAX_FILE_SIZE) {
      throw new AppError(
        "FILE_TOO_LARGE",
        `File size exceeds maximum allowed (${env.UPLOAD_MAX_FILE_SIZE} bytes)`,
        413
      );
    }

    // Determine file type from extension
    const ext = filename.split(".").pop()?.toLowerCase();
    const allowedTypes = ["mcap", "bag", "db3"];
    if (!ext || !allowedTypes.includes(ext)) {
      throw new AppError(
        "INVALID_FILE_TYPE",
        `File type must be one of: ${allowedTypes.join(", ")}`,
        400
      );
    }

    // Get device name if deviceId provided
    let deviceName: string | null = null;
    if (deviceId) {
      const device = await deviceRepository.findById(deviceId);
      deviceName = device?.name ?? null;
    }

    // Extract metadata from recording files (MCAP, bag)
    let startTime: Date | undefined;
    let endTime: Date | undefined;
    let duration: number | undefined;
    let topicCount: number | undefined;
    let messageCount: number | undefined;
    let topics: Array<{ name: string; type: string; messageCount: number }> | undefined;

    if (ext === "mcap" || ext === "bag") {
      const metadata = await extractRecordingMetadata(data, filename);
      if (metadata) {
        startTime = metadata.startTime;
        endTime = metadata.endTime;
        duration = metadata.duration > 0 ? metadata.duration : undefined;
        topicCount = metadata.topics.length > 0 ? metadata.topics.length : undefined;
        messageCount = metadata.messageCount > 0 ? metadata.messageCount : undefined;

        // Store topic information
        if (metadata.topics.length > 0) {
          topics = metadata.topics.map((t) => ({
            name: t.name,
            type: t.schemaName ?? "unknown",
            messageCount: t.messageCount,
          }));
        }
      }
    }

    // Generate storage key and upload
    const storageKey = storageService.generateKey(deviceId ?? "user-uploads", filename);
    const url = await storageService.upload(storageKey, data);

    // Create recording record
    const recordingId = generateId();
    const recording = await recordingRepository.create({
      id: recordingId,
      deviceId: deviceId ?? null,
      userId,
      orgId: orgId ?? null,
      name: filename,
      format: ext as "mcap" | "bag" | "db3",
      size: data.length,
      status: "ready",
      storagePath: storageKey,
      storageUrl: url,
      startTime,
      endTime,
      duration,
      topicCount,
      messageCount,
      topics,
    });

    return {
      id: recording.id,
      deviceId: recording.deviceId,
      deviceName,
      name: recording.name,
      format: recording.format,
      size: recording.size,
      status: recording.status,
      duration: recording.duration,
      startTime: recording.startTime?.toISOString() ?? null,
      endTime: recording.endTime?.toISOString() ?? null,
      topicCount: recording.topicCount,
      storageUrl: recording.storageUrl,
      createdAt: recording.createdAt.toISOString(),
      updatedAt: recording.updatedAt.toISOString(),
    };
  },

  /**
   * Get download URL for a recording
   */
  async getDownloadUrl(id: string, userId: string): Promise<string> {
    const recording = await recordingRepository.findByIdAndUserId(id, userId);
    if (!recording) {
      throw new AppError("RECORDING_NOT_FOUND", "Recording not found", 404);
    }

    if (!recording.storagePath) {
      throw new AppError("RECORDING_NO_FILE", "Recording file not available", 404);
    }

    // For S3 storage, return presigned URL directly
    if (storageService.isS3Enabled()) {
      return await storageService.getSignedUrl(recording.storagePath);
    }

    // For local storage, return API endpoint URL with a temporary access token
    // Generate a short-lived token for this download
    const downloadToken = generateId();

    // Store the download token (expires in 1 hour)
    // For simplicity, we'll use the recording ID + token as the key
    downloadTokens.set(downloadToken, {
      recordingId: id,
      userId,
      expiresAt: Date.now() + 3600 * 1000, // 1 hour
    });

    // The filename is appended to help RemoteDataSourceFactory detect the file type
    return `${env.SERVER_URL}/api/recordings/stream/${downloadToken}/${encodeURIComponent(recording.name)}`;
  },

  /**
   * Get recording file data for download
   */
  async downloadRecording(id: string, userId: string): Promise<{ data: Uint8Array; filename: string; contentType: string }> {
    const recording = await recordingRepository.findByIdAndUserId(id, userId);
    if (!recording) {
      throw new AppError("RECORDING_NOT_FOUND", "Recording not found", 404);
    }

    if (!recording.storagePath) {
      throw new AppError("RECORDING_NO_FILE", "Recording file not available", 404);
    }

    const data = await storageService.download(recording.storagePath);

    // Determine content type based on format
    const contentTypes: Record<string, string> = {
      mcap: "application/octet-stream",
      bag: "application/octet-stream",
      db3: "application/octet-stream",
    };

    return {
      data,
      filename: recording.name,
      contentType: contentTypes[recording.format] ?? "application/octet-stream",
    };
  },
};
