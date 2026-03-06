import { deviceRegistrationRepository, deviceRepository, orgRepository } from "../repositories";
import { AppError } from "../middleware";
import { env } from "../config";
import { generateId, generateToken } from "../utils";
import type {
  DeviceRegisterInitInput,
  DeviceRegisterInitResponse,
  DeviceRegisterPollResponse,
  DeviceRegisterConfirmInput,
  DeviceRegisterConfirmResponse,
  DeviceRegisterInfoResponse,
  DeviceSystemInfo,
} from "../types";

// Characters for registration code (excluding confusing chars like 0/O, 1/I/l)
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Generate a registration code in format XXXX-XXXX
 */
function generateRegistrationCode(): string {
  let code = "";
  for (let i = 0; i < 8; i++) {
    if (i === 4) {
      code += "-";
    }
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export const deviceRegistrationService = {
  /**
   * Initialize device registration from flora-agent CLI
   * Creates a pending registration request and returns registration URL
   */
  async initRegistration(
    input: DeviceRegisterInitInput
  ): Promise<DeviceRegisterInitResponse> {
    // Check if there's already a pending registration for this machine
    const existing = await deviceRegistrationRepository.findPendingByMachineId(
      input.machineId
    );

    if (existing) {
      // Return existing registration info
      const expiresIn = Math.max(
        0,
        Math.floor((existing.expiresAt.getTime() - Date.now()) / 1000)
      );

      return {
        code: existing.code,
        registrationUrl: `${env.FRONTEND_URL}/devices/register?code=${existing.code}`,
        expiresAt: existing.expiresAt.toISOString(),
        expiresIn,
      };
    }

    // Generate unique registration code
    let code: string;
    let attempts = 0;
    const maxAttempts = 10;

    do {
      code = generateRegistrationCode();
      const existingCode = await deviceRegistrationRepository.findByCode(code);
      if (!existingCode) {
        break;
      }
      attempts++;
    } while (attempts < maxAttempts);

    if (attempts >= maxAttempts) {
      throw new AppError(
        "CODE_GENERATION_FAILED",
        "Failed to generate unique registration code",
        500
      );
    }

    // Calculate expiry time
    const expiresAt = new Date(
      Date.now() + env.DEVICE_REGISTRATION_EXPIRY_MINUTES * 60 * 1000
    );

    // Create registration request
    const request = await deviceRegistrationRepository.create({
      id: generateId(),
      code,
      machineId: input.machineId,
      hostname: input.hostname,
      platform: input.platform,
      ipAddress: input.ipAddress,
      systemInfo: input.systemInfo ? JSON.stringify(input.systemInfo) : undefined,
      expiresAt,
    });

    return {
      code: request.code,
      registrationUrl: `${env.FRONTEND_URL}/devices/register?code=${request.code}`,
      expiresAt: request.expiresAt.toISOString(),
      expiresIn: env.DEVICE_REGISTRATION_EXPIRY_MINUTES * 60,
    };
  },

  /**
   * Poll registration status from flora-agent CLI
   */
  async pollRegistration(code: string): Promise<DeviceRegisterPollResponse> {
    const request = await deviceRegistrationRepository.findByCode(code);

    if (!request) {
      throw new AppError("REGISTRATION_NOT_FOUND", "Registration not found", 404);
    }

    // Check if expired
    if (request.expiresAt < new Date() && request.status === "pending") {
      await deviceRegistrationRepository.updateStatus(request.id, "expired");
      return { status: "expired" };
    }

    if (request.status === "expired") {
      return { status: "expired" };
    }

    if (request.status === "pending") {
      return { status: "pending" };
    }

    // Status is "completed"
    if (!request.deviceToken || !request.deviceId || !request.deviceName) {
      throw new AppError(
        "REGISTRATION_INCOMPLETE",
        "Registration data is incomplete",
        500
      );
    }

    // Get organization name if exists
    let organizationName: string | null = null;
    if (request.organizationId) {
      const org = await orgRepository.findById(request.organizationId);
      organizationName = org?.name ?? null;
    }

    // Parse watch paths
    let watchPaths: string[] = [];
    if (request.watchPaths) {
      try {
        watchPaths = JSON.parse(request.watchPaths);
      } catch {
        watchPaths = [];
      }
    }

    return {
      status: "completed",
      deviceToken: request.deviceToken,
      device: {
        id: request.deviceId,
        name: request.deviceName,
        type: request.deviceType || "robot",
        organizationId: request.organizationId,
        organizationName,
      },
      config: {
        watchPaths,
        uploadChunkSize: env.UPLOAD_CHUNK_SIZE,
        heartbeatInterval: 30, // seconds
      },
    };
  },

  /**
   * Get registration info for web page display
   */
  async getRegistrationInfo(code: string): Promise<DeviceRegisterInfoResponse> {
    const request = await deviceRegistrationRepository.findPendingByCode(code);

    if (!request) {
      throw new AppError(
        "REGISTRATION_NOT_FOUND",
        "Registration not found or expired",
        404
      );
    }

    // Parse system info
    let systemInfo: DeviceSystemInfo | null = null;
    if (request.systemInfo) {
      try {
        systemInfo = JSON.parse(request.systemInfo);
      } catch {
        systemInfo = null;
      }
    }

    const expiresIn = Math.max(
      0,
      Math.floor((request.expiresAt.getTime() - Date.now()) / 1000)
    );

    return {
      code: request.code,
      machineId: request.machineId,
      hostname: request.hostname,
      platform: request.platform,
      ipAddress: request.ipAddress,
      systemInfo,
      expiresAt: request.expiresAt.toISOString(),
      expiresIn,
    };
  },

  /**
   * Confirm registration from web (requires authenticated user)
   */
  async confirmRegistration(
    userId: string,
    input: DeviceRegisterConfirmInput
  ): Promise<DeviceRegisterConfirmResponse> {
    // Find pending registration
    const request = await deviceRegistrationRepository.findPendingByCode(input.code);

    if (!request) {
      throw new AppError(
        "REGISTRATION_NOT_FOUND",
        "Registration not found or expired",
        404
      );
    }

    // Validate organization if provided
    if (input.organizationId) {
      const isMember = await orgRepository.isMember(
        input.organizationId,
        userId
      );
      if (!isMember) {
        throw new AppError(
          "ORG_NOT_FOUND",
          "Organization not found or you don't have access",
          403
        );
      }
    }

    // Check if a device with the same machineId already exists for this user
    const existingDevice = await deviceRepository.findByMachineIdAndUserId(
      request.machineId,
      userId
    );

    let deviceId: string;
    let deviceToken: string;

    if (existingDevice) {
      // Update existing device
      deviceId = existingDevice.id;
      deviceToken = generateToken();
      const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 1 year

      await deviceRepository.updateById(existingDevice.id, {
        name: input.name,
        type: input.type,
        orgId: input.organizationId,
        ipAddress: request.ipAddress,
        deviceToken,
        deviceTokenExpiresAt: expiresAt,
        status: "online",
        lastSeen: new Date(),
      });
    } else {
      // Create new device
      deviceId = generateId();
      deviceToken = generateToken();
      const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 1 year

      await deviceRepository.create({
        id: deviceId,
        userId,
        orgId: input.organizationId,
        machineId: request.machineId,
        name: input.name,
        type: input.type,
        ipAddress: request.ipAddress,
        deviceToken,
        deviceTokenExpiresAt: expiresAt,
        status: "online",
        lastSeen: new Date(),
      });
    }

    // Complete registration request
    await deviceRegistrationRepository.complete(request.id, {
      userId,
      organizationId: input.organizationId,
      deviceName: input.name,
      deviceType: input.type,
      watchPaths: input.watchPaths,
      deviceId,
      deviceToken,
    });

    return { success: true };
  },
};
