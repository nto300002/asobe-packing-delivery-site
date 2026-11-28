import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const appSessions = sqliteTable("app_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull(),
  email: text("email").notNull().default(""),
  displayName: text("display_name").notNull().default(""),
  lastActivityMs: integer("last_activity_ms").notNull(),
  createdAtMs: integer("created_at_ms").notNull(),
}, table => [index("app_sessions_user_id_idx").on(table.userId)]);

export const oauthStates = sqliteTable("oauth_states", {
  stateHash: text("state_hash").primaryKey(),
  browserTokenHash: text("browser_token_hash").notNull(),
  nonce: text("nonce").notNull(),
  codeVerifier: text("code_verifier").notNull(),
  returnTo: text("return_to").notNull(),
  expiresAtMs: integer("expires_at_ms").notNull(),
  createdAtMs: integer("created_at_ms").notNull(),
}, table => [index("oauth_states_expires_at_idx").on(table.expiresAtMs)]);

export const staffIdentities = sqliteTable("staff_identities", {
  googleSub: text("google_sub").primaryKey(),
  userId: text("user_id").notNull(),
  email: text("email").notNull().default(""),
  createdAt: text("created_at").notNull(),
}, table => [index("staff_identities_user_id_idx").on(table.userId)]);

export const variants = sqliteTable("variants", {
  number: integer("number").primaryKey(),
  createdAt: text("created_at").notNull().default(""),
});

export const balances = sqliteTable("balances", {
  number: integer("number").primaryKey().references(() => variants.number),
  cardWork: integer("card_work").notNull().default(0),
  candyReady: integer("candy_ready").notNull().default(0),
  candyWork: integer("candy_work").notNull().default(0),
  stock: integer("stock").notNull().default(0),
});

export const deliveries = sqliteTable("deliveries", {
  id: text("id").primaryKey(),
  deliveryDate: text("delivery_date").notNull(),
  createdAt: text("created_at").notNull(),
  isHistorical: integer("is_historical", { mode: "boolean" }).notNull().default(false),
}, table => [index("idx_deliveries_delivery_date").on(table.deliveryDate)]);

export const deliveryLines = sqliteTable("delivery_lines", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  deliveryId: text("delivery_id").notNull().references(() => deliveries.id),
  number: integer("number").notNull().references(() => variants.number),
  quantity: integer("quantity").notNull(),
}, table => [uniqueIndex("idx_delivery_lines_delivery_number").on(table.deliveryId, table.number)]);

export const staffAccounts = sqliteTable("staff_accounts", {
  accessSub: text("access_sub").primaryKey(),
  email: text("email").notNull(),
  role: text("role").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  updatedAt: text("updated_at").notNull(),
});

export const staffCandidates = sqliteTable("staff_candidates", {
  accessSub: text("access_sub").primaryKey(),
  email: text("email").notNull(),
  lastSeenAt: text("last_seen_at").notNull(),
});

export const auditLogs = sqliteTable("audit_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  actorSub: text("actor_sub").notNull(),
  occurredAt: text("occurred_at").notNull(),
  action: text("action").notNull(),
  target: text("target").notNull(),
}, table => [index("audit_logs_occurred_at_idx").on(table.occurredAt)]);
