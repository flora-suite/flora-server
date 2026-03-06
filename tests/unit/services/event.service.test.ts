/**
 * Unit tests for event.service.ts
 */

import { describe, test, expect, beforeEach, mock } from "bun:test";
import "../../setup";
import { AppError } from "../../../src/middleware/error";
import {
  createMockEventRepository,
  createMockDeviceRepository,
  resetMockStore,
  getMockStore,
} from "../../mocks";
import {
  createTestEvent,
  createTestDevice,
  createTestUser,
} from "../../mocks/factories";
import { generateId } from "../../../src/utils";

// Type for the event service module
type EventServiceModule = typeof import("../../../src/services/event.service");

describe("EventService", () => {
  let eventService: EventServiceModule["eventService"];
  let mockEventRepository: ReturnType<typeof createMockEventRepository>;
  let mockDeviceRepository: ReturnType<typeof createMockDeviceRepository>;

  beforeEach(async () => {
    // Reset mock store before each test
    resetMockStore();
    mockEventRepository = createMockEventRepository();
    mockDeviceRepository = createMockDeviceRepository();

    // Mock the repositories
    mock.module("../../../src/repositories", () => ({
      eventRepository: mockEventRepository,
      deviceRepository: mockDeviceRepository,
    }));

    // Re-import event service to use mocked repository
    const module = await import("../../../src/services/event.service");
    eventService = module.eventService;
  });

  describe("getEvents", () => {
    test("should return empty list when no events exist", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      const result = await eventService.getEvents(device.id, user.id, {});

      expect(result.data).toEqual([]);
      expect(result.total).toBe(0);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(20);
    });

    test("should return all events for device", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      const event1 = createTestEvent({
        deviceId: device.id,
        eventType: "maintenance",
        description: "Event 1",
        createdBy: user.id,
      });
      const event2 = createTestEvent({
        deviceId: device.id,
        eventType: "upgrade",
        description: "Event 2",
        createdBy: user.id,
      });
      getMockStore().events.set(event1.id, event1);
      getMockStore().events.set(event2.id, event2);

      const result = await eventService.getEvents(device.id, user.id, {});

      expect(result.data.length).toBe(2);
      expect(result.total).toBe(2);
    });

    test("should throw error for non-existent device", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      try {
        await eventService.getEvents("nonexistent-device", user.id, {});
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("DEVICE_NOT_FOUND");
        expect((error as AppError).statusCode).toBe(404);
      }
    });

    test("should throw error for device belonging to other user", async () => {
      const user1 = createTestUser();
      const user2 = createTestUser();
      const device = createTestDevice({ userId: user1.id });
      getMockStore().users.set(user1.id, user1);
      getMockStore().users.set(user2.id, user2);
      getMockStore().devices.set(device.id, device);

      try {
        await eventService.getEvents(device.id, user2.id, {});
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("DEVICE_NOT_FOUND");
      }
    });

    test("should filter events by eventType", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      const maintenanceEvent = createTestEvent({
        deviceId: device.id,
        eventType: "maintenance",
        createdBy: user.id,
      });
      const upgradeEvent = createTestEvent({
        deviceId: device.id,
        eventType: "upgrade",
        createdBy: user.id,
      });
      getMockStore().events.set(maintenanceEvent.id, maintenanceEvent);
      getMockStore().events.set(upgradeEvent.id, upgradeEvent);

      const result = await eventService.getEvents(device.id, user.id, {
        eventType: "maintenance",
      });

      expect(result.data.length).toBe(1);
      expect(result.data[0]!.eventType).toBe("maintenance");
    });

    test("should support pagination", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      // Create 5 events
      for (let i = 0; i < 5; i++) {
        const event = createTestEvent({
          deviceId: device.id,
          description: `Event ${i}`,
          createdBy: user.id,
        });
        getMockStore().events.set(event.id, event);
      }

      const result = await eventService.getEvents(device.id, user.id, {
        page: 2,
        pageSize: 2,
      });

      expect(result.data.length).toBe(2);
      expect(result.total).toBe(5);
      expect(result.page).toBe(2);
      expect(result.pageSize).toBe(2);
    });
  });

  describe("getEvent", () => {
    test("should return event for valid id", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      const event = createTestEvent({
        deviceId: device.id,
        eventType: "maintenance",
        description: "Test maintenance event",
        duration: 60,
        createdBy: user.id,
      });
      getMockStore().events.set(event.id, event);

      const result = await eventService.getEvent(event.id, device.id, user.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(event.id);
      expect(result.eventType).toBe("maintenance");
      expect(result.description).toBe("Test maintenance event");
      expect(result.duration).toBe(60);
    });

    test("should throw error for non-existent device", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      try {
        await eventService.getEvent("event-id", "nonexistent-device", user.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("DEVICE_NOT_FOUND");
      }
    });

    test("should throw error for non-existent event", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      try {
        await eventService.getEvent("nonexistent-event", device.id, user.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("EVENT_NOT_FOUND");
        expect((error as AppError).statusCode).toBe(404);
      }
    });
  });

  describe("createEvent", () => {
    test("should create event successfully", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      const input = {
        eventType: "maintenance" as const,
        description: "Monthly maintenance",
        startTime: new Date().toISOString(),
        duration: 120,
        metadata: { technician: "John" },
      };

      const result = await eventService.createEvent(device.id, user.id, input);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.eventType).toBe("maintenance");
      expect(result.description).toBe("Monthly maintenance");
      expect(result.duration).toBe(120);
      expect(result.metadata).toEqual({ technician: "John" });
    });

    test("should throw error for non-existent device", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const input = {
        eventType: "maintenance" as const,
        description: "Test",
        startTime: new Date().toISOString(),
        duration: 60,
      };

      try {
        await eventService.createEvent("nonexistent-device", user.id, input);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("DEVICE_NOT_FOUND");
      }
    });

    test("should create event with different event types", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      const eventTypes = ["upgrade", "repair", "replacement", "inspection", "other"] as const;

      for (const eventType of eventTypes) {
        const input = {
          eventType,
          description: `${eventType} event`,
          startTime: new Date().toISOString(),
          duration: 30,
        };

        const result = await eventService.createEvent(device.id, user.id, input);
        expect(result.eventType).toBe(eventType);
      }
    });
  });

  describe("updateEvent", () => {
    test("should update event successfully", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      const event = createTestEvent({
        deviceId: device.id,
        eventType: "maintenance",
        description: "Original description",
        duration: 60,
        createdBy: user.id,
      });
      getMockStore().events.set(event.id, event);

      const input = {
        description: "Updated description",
        duration: 90,
      };

      const result = await eventService.updateEvent(event.id, device.id, user.id, input);

      expect(result.description).toBe("Updated description");
      expect(result.duration).toBe(90);
      expect(result.eventType).toBe("maintenance"); // Unchanged
    });

    test("should update event type", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      const event = createTestEvent({
        deviceId: device.id,
        eventType: "maintenance",
        createdBy: user.id,
      });
      getMockStore().events.set(event.id, event);

      const result = await eventService.updateEvent(event.id, device.id, user.id, {
        eventType: "upgrade",
      });

      expect(result.eventType).toBe("upgrade");
    });

    test("should throw error for non-existent device", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      try {
        await eventService.updateEvent("event-id", "nonexistent-device", user.id, {});
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("DEVICE_NOT_FOUND");
      }
    });

    test("should throw error for non-existent event", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      try {
        await eventService.updateEvent("nonexistent-event", device.id, user.id, {});
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("EVENT_NOT_FOUND");
      }
    });
  });

  describe("deleteEvent", () => {
    test("should delete event successfully", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      const event = createTestEvent({
        deviceId: device.id,
        createdBy: user.id,
      });
      getMockStore().events.set(event.id, event);

      const result = await eventService.deleteEvent(event.id, device.id, user.id);

      expect(result).toBe(true);
      expect(getMockStore().events.has(event.id)).toBe(false);
    });

    test("should throw error for non-existent device", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      try {
        await eventService.deleteEvent("event-id", "nonexistent-device", user.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("DEVICE_NOT_FOUND");
      }
    });

    test("should return false for non-existent event", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      const result = await eventService.deleteEvent("nonexistent-event", device.id, user.id);

      expect(result).toBe(false);
    });
  });

  // ===== Global Event Methods =====

  describe("getAllEvents", () => {
    test("should return empty list when no events exist", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const result = await eventService.getAllEvents(user.id, {});

      expect(result.data).toEqual([]);
      expect(result.total).toBe(0);
    });

    test("should return events across all user devices", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device1 = createTestDevice({ userId: user.id, name: "Device 1" });
      const device2 = createTestDevice({ userId: user.id, name: "Device 2" });
      getMockStore().devices.set(device1.id, device1);
      getMockStore().devices.set(device2.id, device2);

      const event1 = createTestEvent({
        deviceId: device1.id,
        description: "Event on device 1",
        createdBy: user.id,
      });
      const event2 = createTestEvent({
        deviceId: device2.id,
        description: "Event on device 2",
        createdBy: user.id,
      });
      getMockStore().events.set(event1.id, event1);
      getMockStore().events.set(event2.id, event2);

      const result = await eventService.getAllEvents(user.id, {});

      expect(result.data.length).toBe(2);
      expect(result.total).toBe(2);
    });

    test("should not return events from other users", async () => {
      const user1 = createTestUser();
      const user2 = createTestUser();
      getMockStore().users.set(user1.id, user1);
      getMockStore().users.set(user2.id, user2);

      const device1 = createTestDevice({ userId: user1.id });
      const device2 = createTestDevice({ userId: user2.id });
      getMockStore().devices.set(device1.id, device1);
      getMockStore().devices.set(device2.id, device2);

      const event1 = createTestEvent({
        deviceId: device1.id,
        description: "User1 event",
        createdBy: user1.id,
      });
      const event2 = createTestEvent({
        deviceId: device2.id,
        description: "User2 event",
        createdBy: user2.id,
      });
      getMockStore().events.set(event1.id, event1);
      getMockStore().events.set(event2.id, event2);

      const result = await eventService.getAllEvents(user1.id, {});

      expect(result.data.length).toBe(1);
      expect(result.data[0]!.description).toBe("User1 event");
    });

    test("should filter by deviceId", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device1 = createTestDevice({ userId: user.id, name: "Device 1" });
      const device2 = createTestDevice({ userId: user.id, name: "Device 2" });
      getMockStore().devices.set(device1.id, device1);
      getMockStore().devices.set(device2.id, device2);

      const event1 = createTestEvent({ deviceId: device1.id, createdBy: user.id });
      const event2 = createTestEvent({ deviceId: device2.id, createdBy: user.id });
      getMockStore().events.set(event1.id, event1);
      getMockStore().events.set(event2.id, event2);

      const result = await eventService.getAllEvents(user.id, { deviceId: device1.id });

      expect(result.data.length).toBe(1);
    });

    test("should include deviceName in response", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device = createTestDevice({ userId: user.id, name: "Test Robot" });
      getMockStore().devices.set(device.id, device);

      const event = createTestEvent({ deviceId: device.id, createdBy: user.id });
      getMockStore().events.set(event.id, event);

      const result = await eventService.getAllEvents(user.id, {});

      expect(result.data.length).toBe(1);
      expect(result.data[0]!.deviceName).toBe("Test Robot");
    });
  });

  describe("getEventById", () => {
    test("should return event for valid id", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device = createTestDevice({ userId: user.id, name: "Test Device" });
      getMockStore().devices.set(device.id, device);

      const event = createTestEvent({
        deviceId: device.id,
        description: "Test event",
        createdBy: user.id,
      });
      getMockStore().events.set(event.id, event);

      const result = await eventService.getEventById(event.id, user.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(event.id);
      expect(result.description).toBe("Test event");
      expect(result.deviceName).toBe("Test Device");
    });

    test("should throw error for non-existent event", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      try {
        await eventService.getEventById("nonexistent-event", user.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("EVENT_NOT_FOUND");
        expect((error as AppError).statusCode).toBe(404);
      }
    });

    test("should throw error for event belonging to other user", async () => {
      const user1 = createTestUser();
      const user2 = createTestUser();
      getMockStore().users.set(user1.id, user1);
      getMockStore().users.set(user2.id, user2);

      const device = createTestDevice({ userId: user1.id });
      getMockStore().devices.set(device.id, device);

      const event = createTestEvent({ deviceId: device.id, createdBy: user1.id });
      getMockStore().events.set(event.id, event);

      try {
        await eventService.getEventById(event.id, user2.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("EVENT_NOT_FOUND");
      }
    });
  });

  describe("createGlobalEvent", () => {
    test("should create event successfully", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device = createTestDevice({ userId: user.id, name: "Test Robot" });
      getMockStore().devices.set(device.id, device);

      const input = {
        deviceId: device.id,
        eventType: "maintenance" as const,
        description: "Global event test",
        startTime: new Date().toISOString(),
        duration: 45,
      };

      const result = await eventService.createGlobalEvent(user.id, input);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.description).toBe("Global event test");
      expect(result.deviceName).toBe("Test Robot");
    });

    test("should throw error for non-existent device", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const input = {
        deviceId: "nonexistent-device",
        eventType: "maintenance" as const,
        description: "Test",
        startTime: new Date().toISOString(),
        duration: 30,
      };

      try {
        await eventService.createGlobalEvent(user.id, input);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("DEVICE_NOT_FOUND");
      }
    });

    test("should throw error for device belonging to other user", async () => {
      const user1 = createTestUser();
      const user2 = createTestUser();
      getMockStore().users.set(user1.id, user1);
      getMockStore().users.set(user2.id, user2);

      const device = createTestDevice({ userId: user1.id });
      getMockStore().devices.set(device.id, device);

      const input = {
        deviceId: device.id,
        eventType: "maintenance" as const,
        description: "Test",
        startTime: new Date().toISOString(),
        duration: 30,
      };

      try {
        await eventService.createGlobalEvent(user2.id, input);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("DEVICE_NOT_FOUND");
      }
    });
  });

  describe("updateGlobalEvent", () => {
    test("should update event successfully", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device = createTestDevice({ userId: user.id, name: "Robot" });
      getMockStore().devices.set(device.id, device);

      const event = createTestEvent({
        deviceId: device.id,
        description: "Original",
        createdBy: user.id,
      });
      getMockStore().events.set(event.id, event);

      const result = await eventService.updateGlobalEvent(event.id, user.id, {
        description: "Updated",
      });

      expect(result.description).toBe("Updated");
      expect(result.deviceName).toBe("Robot");
    });

    test("should throw error for non-existent event", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      try {
        await eventService.updateGlobalEvent("nonexistent-event", user.id, {});
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("EVENT_NOT_FOUND");
      }
    });
  });

  describe("deleteGlobalEvent", () => {
    test("should delete event successfully", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device = createTestDevice({ userId: user.id });
      getMockStore().devices.set(device.id, device);

      const event = createTestEvent({ deviceId: device.id, createdBy: user.id });
      getMockStore().events.set(event.id, event);

      const result = await eventService.deleteGlobalEvent(event.id, user.id);

      expect(result).toBe(true);
      expect(getMockStore().events.has(event.id)).toBe(false);
    });

    test("should return false for non-existent event", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const result = await eventService.deleteGlobalEvent("nonexistent-event", user.id);

      expect(result).toBe(false);
    });

    test("should return false for event belonging to other user", async () => {
      const user1 = createTestUser();
      const user2 = createTestUser();
      getMockStore().users.set(user1.id, user1);
      getMockStore().users.set(user2.id, user2);

      const device = createTestDevice({ userId: user1.id });
      getMockStore().devices.set(device.id, device);

      const event = createTestEvent({ deviceId: device.id, createdBy: user1.id });
      getMockStore().events.set(event.id, event);

      const result = await eventService.deleteGlobalEvent(event.id, user2.id);

      expect(result).toBe(false);
      expect(getMockStore().events.has(event.id)).toBe(true); // Event should still exist
    });
  });
});
