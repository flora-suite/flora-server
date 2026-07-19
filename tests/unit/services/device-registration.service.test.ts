import { beforeEach, describe, expect, mock, test } from "bun:test";
import "../../setup";
import { AppError } from "../../../src/middleware/error";
import type { DeviceRegistrationRequest } from "../../../src/db/schema";

type ServiceModule = typeof import("../../../src/services/device-registration.service");

function request(overrides: Partial<DeviceRegistrationRequest> = {}): DeviceRegistrationRequest {
  return {
    id: "request-1",
    code: "ABCD-EFGH",
    machineId: "machine-1",
    hostname: "robot-1",
    platform: "linux/amd64",
    ipAddress: "192.168.1.10",
    systemInfo: null,
    userId: null,
    organizationId: null,
    deviceName: null,
    deviceType: null,
    watchPaths: null,
    deviceId: null,
    deviceToken: null,
    status: "pending",
    expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    createdAt: new Date(),
    completedAt: null,
    ...overrides,
  };
}

describe("DeviceRegistrationService", () => {
  let service: ServiceModule["deviceRegistrationService"];
  let requests: Map<string, DeviceRegistrationRequest>;
  let devices: Map<string, { id: string; userId: string; machineId: string | null }>;
  let memberships: Set<string>;

  beforeEach(async () => {
    requests = new Map();
    devices = new Map();
    memberships = new Set();

    const registrationRepository = {
      findPendingByMachineId: mock(async (machineId: string) =>
        Array.from(requests.values()).find((entry) => entry.machineId === machineId && entry.status === "pending") ?? null),
      findByCode: mock(async (code: string) =>
        Array.from(requests.values()).find((entry) => entry.code === code) ?? null),
      findPendingByCode: mock(async (code: string) => {
        const entry = Array.from(requests.values()).find((item) => item.code === code);
        return entry && entry.status === "pending" && entry.expiresAt > new Date() ? entry : null;
      }),
      create: mock(async (data: DeviceRegistrationRequest) => {
        const created = request(data);
        requests.set(created.id, created);
        return created;
      }),
      updateStatus: mock(async (id: string, status: "pending" | "completed" | "expired") => {
        const entry = requests.get(id);
        if (!entry) return null;
        const updated = { ...entry, status } as DeviceRegistrationRequest;
        requests.set(id, updated);
        return updated;
      }),
      complete: mock(async (id: string, data: { userId: string; organizationId?: string; deviceName: string; deviceType: string; watchPaths?: string[]; deviceId: string; deviceToken: string }) => {
        const entry = requests.get(id);
        if (!entry) return null;
        const completed = request({
          ...entry,
          ...data,
          watchPaths: data.watchPaths ? JSON.stringify(data.watchPaths) : null,
          status: "completed",
          completedAt: new Date(),
        });
        requests.set(id, completed);
        return completed;
      }),
    };

    const deviceRepository = {
      findByMachineIdAndUserId: mock(async (machineId: string, userId: string) =>
        Array.from(devices.values()).find((device) => device.machineId === machineId && device.userId === userId) ?? null),
      create: mock(async (data: { id: string; userId: string; machineId?: string | null }) => {
        devices.set(data.id, { id: data.id, userId: data.userId, machineId: data.machineId ?? null });
      }),
      updateById: mock(async () => null),
    };

    mock.module("../../../src/repositories", () => ({
      deviceRegistrationRepository: registrationRepository,
      deviceRepository,
      orgRepository: {
        isMember: async (orgId: string, userId: string) => memberships.has(`${orgId}:${userId}`),
        findById: async () => null,
      },
    }));
    mock.module("../../../src/config", () => ({
      env: {
        FRONTEND_URL: "https://app.flora.fan",
        DEVICE_REGISTRATION_EXPIRY_MINUTES: 15,
        UPLOAD_CHUNK_SIZE: 10 * 1024 * 1024,
      },
    }));

    service = (await import("../../../src/services/device-registration.service")).deviceRegistrationService;
  });

  test("reuses an active registration request for the same machine", async () => {
    const existing = request();
    requests.set(existing.id, existing);

    const result = await service.initRegistration({ machineId: existing.machineId });

    expect(result.code).toBe(existing.code);
    expect(result.registrationUrl).toBe(`https://app.flora.fan/devices/register?code=${existing.code}`);
  });

  test("creates a registration request with a valid code and expiry", async () => {
    const result = await service.initRegistration({ machineId: "machine-new", hostname: "robot-new" });

    expect(result.code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(result.expiresIn).toBe(900);
    expect(requests.size).toBe(1);
  });

  test("reports pending, expired, and completed registration states", async () => {
    const pending = request();
    requests.set(pending.id, pending);
    expect(await service.pollRegistration(pending.code)).toEqual({ status: "pending" });

    const expired = request({ id: "request-expired", code: "WXYZ-2345", expiresAt: new Date(Date.now() - 1) });
    requests.set(expired.id, expired);
    expect(await service.pollRegistration(expired.code)).toEqual({ status: "expired" });

    const completed = request({
      id: "request-completed",
      code: "JKLM-6789",
      status: "completed",
      deviceId: "device-1",
      deviceToken: "device-token",
      deviceName: "Robot",
      deviceType: "robot",
      watchPaths: JSON.stringify(["/bags"]),
    });
    requests.set(completed.id, completed);
    const result = await service.pollRegistration(completed.code);
    expect(result).toMatchObject({ status: "completed", deviceToken: "device-token" });
  });

  test("requires organization membership before confirmation", async () => {
    const pending = request();
    requests.set(pending.id, pending);

    await expect(service.confirmRegistration("user-1", {
      code: pending.code,
      name: "Robot",
      type: "robot",
      organizationId: "org-1",
    })).rejects.toMatchObject({ code: "ORG_NOT_FOUND" } satisfies Partial<AppError>);
  });

  test("confirms a request, creates a device, and returns credentials to polling", async () => {
    const pending = request();
    requests.set(pending.id, pending);

    await expect(service.confirmRegistration("user-1", {
      code: pending.code,
      name: "Robot",
      type: "robot",
      watchPaths: ["/bags"],
    })).resolves.toEqual({ success: true });

    const result = await service.pollRegistration(pending.code);
    expect(result).toMatchObject({ status: "completed", device: { name: "Robot" }, config: { watchPaths: ["/bags"] } });
    expect(devices.size).toBe(1);
  });
});
