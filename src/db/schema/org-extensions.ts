import { pgTable, text, timestamp, boolean, pgEnum, primaryKey } from "drizzle-orm/pg-core";

import { organizations } from "./organizations";
import { users } from "./users";

// Extension status enum
export const extensionStatusEnum = pgEnum("extension_status", [
  "pending", // Awaiting admin approval
  "approved", // Approved and available
  "rejected", // Rejected by admin
]);

// Extensions table - stores extension packages
export const extensions = pgTable("extensions", {
  id: text("id").primaryKey(),
  orgId: text("org_id")
    .references(() => organizations.id, { onDelete: "cascade" })
    .notNull(),
  uploadedByUserId: text("uploaded_by_user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  name: text("name").notNull(),
  displayName: text("display_name").notNull(),
  description: text("description"),
  version: text("version").notNull(),
  // Storage path for the extension package file
  storagePath: text("storage_path").notNull(),
  // Extension status (pending approval, approved, rejected)
  status: extensionStatusEnum("status").default("pending").notNull(),
  // Admin who reviewed the extension
  reviewedByUserId: text("reviewed_by_user_id").references(() => users.id),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewNote: text("review_note"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// Organization extension settings - which extensions are default/enabled for an org
export const orgExtensionSettings = pgTable(
  "org_extension_settings",
  {
    orgId: text("org_id")
      .references(() => organizations.id, { onDelete: "cascade" })
      .notNull(),
    extensionId: text("extension_id")
      .references(() => extensions.id, { onDelete: "cascade" })
      .notNull(),
    // Whether this extension is installed by default for new users
    isDefault: boolean("is_default").default(false).notNull(),
    // Whether this extension is enabled for the organization
    isEnabled: boolean("is_enabled").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.orgId, table.extensionId] })],
);

// Type exports
export type Extension = typeof extensions.$inferSelect;
export type NewExtension = typeof extensions.$inferInsert;
export type ExtensionStatus = "pending" | "approved" | "rejected";
export type OrgExtensionSetting = typeof orgExtensionSettings.$inferSelect;
export type NewOrgExtensionSetting = typeof orgExtensionSettings.$inferInsert;
