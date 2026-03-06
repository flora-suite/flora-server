import { pgTable, text, timestamp, jsonb } from "drizzle-orm/pg-core";
import { users } from "./users";
import { organizations } from "./organizations";

/**
 * Layout permission types
 * - CREATOR_WRITE: Only the creator can write (personal layout)
 * - ORG_READ: Organization members can read
 * - ORG_WRITE: Organization members can write
 */
export type LayoutPermission = "CREATOR_WRITE" | "ORG_READ" | "ORG_WRITE";

export const layouts = pgTable("layouts", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  // Optional organization ownership - if set, the layout belongs to an organization
  orgId: text("org_id").references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  permission: text("permission").$type<LayoutPermission>().notNull().default("CREATOR_WRITE"),
  data: jsonb("data").notNull(),
  savedAt: timestamp("saved_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type Layout = typeof layouts.$inferSelect;
export type NewLayout = typeof layouts.$inferInsert;
