import { index, int, bigint, mysqlEnum, mysqlTable, primaryKey, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

/** Core user table backing Manus OAuth authentication. */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  username: varchar("username", { length: 32 }).unique(),
  passwordHash: varchar("passwordHash", { length: 256 }),
  schoolName: varchar("schoolName", { length: 200 }),
  grade: int("grade"),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

/** Opaque, revocable sessions for username/password student accounts. */
export const studentSessions = mysqlTable(
  "student_sessions",
  {
    tokenHash: varchar("tokenHash", { length: 64 }).primaryKey().notNull(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expiresAt").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [index("student_sessions_user_idx").on(table.userId)],
);

/** Durable fixed-window quota counters shared across application instances. */
export const usageLedger = mysqlTable("usage_ledger", {
  quotaKey: varchar("quotaKey", { length: 191 }).primaryKey().notNull(),
  windowStartedAt: timestamp("windowStartedAt").notNull(),
  count: bigint("count", { mode: "number", unsigned: true }).notNull().default(0),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [index("usage_ledger_updated_idx").on(table.updatedAt)]);

/** A server-verified activity completion; one score per account, grade, and activity. */
export const studentActivityCompletions = mysqlTable("student_activity_completions", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  grade: int("grade").notNull(),
  activityId: varchar("activityId", { length: 80 }).notNull(),
  points: int("points").notNull().default(10),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("student_activity_user_grade_activity_uidx").on(table.userId, table.grade, table.activityId),
  index("student_activity_grade_points_idx").on(table.grade, table.points, table.userId),
]);

/** Private file metadata. Every query must constrain both id and ownerUserId. */
export const studyFiles = mysqlTable(
  "study_files",
  {
    id: varchar("id", { length: 36 }).primaryKey().notNull(),
    ownerUserId: int("ownerUserId").notNull().references(() => users.id, { onDelete: "restrict" }),
    fileName: varchar("fileName", { length: 200 }).notNull(),
    contentType: varchar("contentType", { length: 64 }).notNull(),
    storageKey: varchar("storageKey", { length: 512 }).notNull().unique(),
    sizeBytes: int("sizeBytes").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    hiddenAt: timestamp("hiddenAt"),
  },
  (table) => [index("study_files_owner_created_idx").on(table.ownerUserId, table.createdAt)],
);

/** Grade-restricted group rooms. Membership authorization is always checked server-side. */
export const chatRooms = mysqlTable("chat_rooms", {
  id: varchar("id", { length: 36 }).primaryKey().notNull(),
  ownerUserId: int("ownerUserId").notNull().references(() => users.id, { onDelete: "restrict" }),
  grade: int("grade").notNull(),
  name: varchar("name", { length: 80 }).notNull(),
  imageKey: varchar("imageKey", { length: 512 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [index("chat_rooms_grade_updated_idx").on(table.grade, table.updatedAt)]);

/** Student room-creation requests; only the two project-owner accounts can review them. */
export const chatRoomCreationRequests = mysqlTable("chat_room_creation_requests", {
  id: varchar("id", { length: 36 }).primaryKey().notNull(),
  requesterUserId: int("requesterUserId").notNull().references(() => users.id, { onDelete: "restrict" }),
  grade: int("grade").notNull(),
  name: varchar("name", { length: 80 }).notNull(),
  status: mysqlEnum("status", ["pending", "approved", "rejected"]).default("pending").notNull(),
  createdRoomId: varchar("createdRoomId", { length: 36 }),
  reviewedByUserId: int("reviewedByUserId").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  reviewedAt: timestamp("reviewedAt"),
}, (table) => [
  index("chat_room_creation_requests_status_created_idx").on(table.status, table.createdAt),
  index("chat_room_creation_requests_requester_status_idx").on(table.requesterUserId, table.status),
]);

/** Durable atomic creation quotas; these limit room creation, never room membership. */
export const chatRoomCreationQuota = mysqlTable("chat_room_creation_quota", {
  scopeKey: varchar("scopeKey", { length: 64 }).primaryKey().notNull(),
  roomCount: int("roomCount", { unsigned: true }).default(0).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const chatRoomMembers = mysqlTable("chat_room_members", {
  roomId: varchar("roomId", { length: 36 }).notNull().references(() => chatRooms.id, { onDelete: "cascade" }),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: mysqlEnum("role", ["owner", "moderator", "member"]).default("member").notNull(),
  joinedAt: timestamp("joinedAt").defaultNow().notNull(),
}, (table) => [
  primaryKey({ name: "chat_room_members_pk", columns: [table.roomId, table.userId] }),
  index("chat_room_members_user_room_idx").on(table.userId, table.roomId),
  index("chat_room_members_room_role_idx").on(table.roomId, table.role),
]);

export const chatRoomMessages = mysqlTable("chat_room_messages", {
  id: int("id").autoincrement().primaryKey(),
  roomId: varchar("roomId", { length: 36 }).notNull().references(() => chatRooms.id, { onDelete: "cascade" }),
  authorUserId: int("authorUserId").notNull().references(() => users.id, { onDelete: "restrict" }),
  body: varchar("body", { length: 1500 }).notNull(),
  attachmentKey: varchar("attachmentKey", { length: 512 }),
  attachmentName: varchar("attachmentName", { length: 200 }),
  attachmentSize: int("attachmentSize"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  index("chat_room_messages_room_id_idx").on(table.roomId, table.id),
  index("chat_room_messages_author_created_idx").on(table.authorUserId, table.createdAt),
  index("chat_room_messages_created_idx").on(table.createdAt),
]);

/** Exact chat display names pinned to one account each; there is no user-edit endpoint. */
export const chatNameReservations = mysqlTable("chat_name_reservations", {
  userId: int("userId").primaryKey().notNull().references(() => users.id, { onDelete: "cascade" }),
  nickname: varchar("nickname", { length: 96 }).notNull().unique(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const directConversations = mysqlTable("direct_conversations", {
  id: varchar("id", { length: 36 }).primaryKey().notNull(),
  pairKey: varchar("pairKey", { length: 64 }).notNull().unique(),
  participantAId: int("participantAId").notNull().references(() => users.id, { onDelete: "cascade" }),
  participantBId: int("participantBId").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  index("direct_conversations_a_created_idx").on(table.participantAId, table.createdAt),
  index("direct_conversations_b_created_idx").on(table.participantBId, table.createdAt),
]);

export const directMessages = mysqlTable("direct_messages", {
  id: int("id").autoincrement().primaryKey(),
  conversationId: varchar("conversationId", { length: 36 }).notNull().references(() => directConversations.id, { onDelete: "cascade" }),
  authorUserId: int("authorUserId").notNull().references(() => users.id, { onDelete: "restrict" }),
  body: varchar("body", { length: 1500 }).notNull(),
  voiceKey: varchar("voiceKey", { length: 512 }),
  voiceMime: varchar("voiceMime", { length: 64 }),
  voiceSize: int("voiceSize"),
  voiceDurationMs: int("voiceDurationMs"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  index("direct_messages_conversation_id_idx").on(table.conversationId, table.id),
  index("direct_messages_author_created_idx").on(table.authorUserId, table.createdAt),
  index("direct_messages_created_idx").on(table.createdAt),
]);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type StudyFile = typeof studyFiles.$inferSelect;
export type InsertStudyFile = typeof studyFiles.$inferInsert;


/** Per-account study assistant transcript, available across signed-in devices. */
export const studyAssistantMessages = mysqlTable("study_assistant_messages", {
  id: int("id").autoincrement().primaryKey(),
  ownerUserId: int("ownerUserId").notNull().references(() => users.id, { onDelete: "cascade" }),
  bookId: varchar("bookId", { length: 100 }).notNull(),
  grade: int("grade").notNull(),
  subject: varchar("subject", { length: 80 }).notNull(),
  role: mysqlEnum("role", ["user", "assistant"]).notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [index("study_assistant_owner_book_id_idx").on(table.ownerUserId, table.bookId, table.id)]);
