import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { FIRST_ADMIN_DISPLAY_NAME, FIRST_ADMIN_LABEL, isPlatformOwnerUsername, platformAccountRoleLabel, platformRoomRole, PLATFORM_OWNER_GROUP_NAMES } from "@shared/platform-owners";
import { getDb } from "./db";

const rowsOf = (result: unknown): Record<string, any>[] =>
  Array.isArray(result) && Array.isArray(result[0]) ? result[0] as Record<string, any>[] : [];

function dbUnavailable(): never { throw new Error("Database is not available"); }

/** Verify privileged project accounts using the canonical database identity, not client display names. */
export async function isProjectOwnerUserId(userId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  const result = await db.execute(sql`SELECT username, role FROM users WHERE id = ${userId} LIMIT 1`);
  const user = rowsOf(result)[0];
  return user?.role === "admin" || isPlatformOwnerUsername(user?.username);
}

export class RoomCreationQuotaExceeded extends Error {
  constructor(readonly scope: "owner" | "global") { super(`Chat room creation limit reached: ${scope}`); }
}

const MAX_ROOMS_PER_OWNER = 20;
const MAX_ROOMS_GLOBAL = 10_000;
const CHAT_MESSAGE_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const CHAT_MESSAGE_CLEANUP_INTERVAL_MS = 60 * 1000;
let lastChatMessageCleanupAt = 0;

async function cleanExpiredChatMessages(tx: { execute: (query: any) => Promise<unknown> }) {
  const now = Date.now();
  if (now - lastChatMessageCleanupAt < CHAT_MESSAGE_CLEANUP_INTERVAL_MS) return;
  lastChatMessageCleanupAt = now;
  const lock = await tx.execute(sql`SELECT GET_LOCK('midaverse:chat-message-cleanup', 0) AS acquired`);
  const lockRows = rowsOf(lock);
  if (Number(lockRows[0]?.acquired) !== 1) return;
  try {
    const cutoff = new Date(Date.now() - CHAT_MESSAGE_RETENTION_MS);
    await tx.execute(sql`DELETE FROM chat_room_messages WHERE createdAt < ${cutoff} ORDER BY createdAt LIMIT 5000`);
    await tx.execute(sql`DELETE FROM direct_messages WHERE createdAt < ${cutoff} ORDER BY createdAt LIMIT 5000`);
  } finally {
    await tx.execute(sql`SELECT RELEASE_LOCK('midaverse:chat-message-cleanup')`);
  }
}

export const GROUP_NICKNAMES: Readonly<Record<string, string>> = Object.freeze({
  ...PLATFORM_OWNER_GROUP_NAMES,
});

function safeDisplayName(username: string | null, name: string | null, reserved: string | null, group = false) {
  const key = username?.normalize("NFKC").toLocaleLowerCase();
  if (key && GROUP_NICKNAMES[key]) return GROUP_NICKNAMES[key];
  if (name === FIRST_ADMIN_DISPLAY_NAME) return `${FIRST_ADMIN_DISPLAY_NAME} · ${FIRST_ADMIN_LABEL}`;
  return reserved ?? (name?.trim() || username || "طالب");
}

async function roomRole(roomId: string, userId: number, grade: number) {
  const db = await getDb();
  if (!db) return null;
  if (await isProjectOwnerUserId(userId)) {
    const accessible = await db.execute(sql`SELECT ownerUserId FROM chat_rooms WHERE id = ${roomId} LIMIT 1`);
    const room = rowsOf(accessible)[0];
    if (!room) return null;
    return platformRoomRole(true, userId, Number(room.ownerUserId));
  }
  const result = await db.execute(sql`SELECT m.role FROM chat_rooms r
    INNER JOIN chat_room_members m ON m.roomId = r.id
    WHERE r.id = ${roomId} AND (r.grade = ${grade} OR r.ownerUserId = ${userId}) AND m.userId = ${userId} LIMIT 1`);
  return rowsOf(result)[0]?.role as "owner" | "moderator" | "member" | undefined ?? null;
}

export async function hasGradeRoomMembership(roomId: string, userId: number, grade: number) {
  return Boolean(await roomRole(roomId, userId, grade));
}

export async function isGradeRoomOwner(roomId: string, userId: number, grade: number) {
  return (await roomRole(roomId, userId, grade)) === "owner";
}

export async function canManageGradeRoom(roomId: string, userId: number, grade: number) {
  const role = await roomRole(roomId, userId, grade);
  return role === "owner" || role === "moderator";
}

export async function listGradeRooms(userId: number, grade: number) {
  const db = await getDb();
  if (!db) return dbUnavailable();
  const platformOwner = await isProjectOwnerUserId(userId);
  const result = await db.execute(sql`SELECT r.id, r.name, r.grade, r.imageKey, r.ownerUserId, r.createdAt, r.updatedAt,
    (SELECT COUNT(*) FROM chat_room_members mc WHERE mc.roomId = r.id) AS memberCount,
    (SELECT mine.role FROM chat_room_members mine WHERE mine.roomId = r.id AND mine.userId = ${userId} LIMIT 1) AS myRole
    FROM chat_rooms r
    ORDER BY r.updatedAt DESC, r.id DESC LIMIT 100`);
  return rowsOf(result).map((room) => ({
    id: room.id as string,
    name: room.name as string,
    grade: Number(room.grade),
    imageUrl: room.imageKey ? `/manus-storage/${room.imageKey}` : null,
    memberCount: Number(room.memberCount),
    myRole: (room.myRole === "owner" ? "owner" : platformOwner ? "moderator" : room.myRole ?? null) as "owner" | "moderator" | "member" | null,
    createdAt: room.createdAt,
  }));
}

type RoomTransaction = { execute: (query: any) => Promise<unknown> };
async function createRoomInTransaction(tx: RoomTransaction, input: { userId: number; grade: number; name: string }) {
  const id = randomUUID();
  for (const quota of [
    { scopeKey: `owner:${input.userId}`, maximum: MAX_ROOMS_PER_OWNER, scope: "owner" as const },
    { scopeKey: "global", maximum: MAX_ROOMS_GLOBAL, scope: "global" as const },
  ]) {
    await tx.execute(sql`INSERT INTO chat_room_creation_quota (scopeKey, roomCount) VALUES (${quota.scopeKey}, 0)
      ON DUPLICATE KEY UPDATE scopeKey = VALUES(scopeKey)`);
    const countResult = await tx.execute(sql`SELECT roomCount FROM chat_room_creation_quota WHERE scopeKey = ${quota.scopeKey} FOR UPDATE`);
    const roomCount = Number(rowsOf(countResult)[0]?.roomCount ?? 0);
    if (roomCount >= quota.maximum) throw new RoomCreationQuotaExceeded(quota.scope);
    await tx.execute(sql`UPDATE chat_room_creation_quota SET roomCount = roomCount + 1 WHERE scopeKey = ${quota.scopeKey}`);
  }
  await tx.execute(sql`INSERT INTO chat_rooms (id, ownerUserId, grade, name) VALUES (${id}, ${input.userId}, ${input.grade}, ${input.name})`);
  await tx.execute(sql`INSERT INTO chat_room_members (roomId, userId, role) VALUES (${id}, ${input.userId}, 'owner')`);
  return { id, name: input.name, grade: input.grade, memberCount: 1, myRole: "owner" as const, imageUrl: null };
}

export async function createGradeRoom(input: { userId: number; grade: number; name: string }) {
  const db = await getDb();
  if (!db) return dbUnavailable();
  return db.transaction((tx) => createRoomInTransaction(tx, input));
}

export async function deleteGradeRoom(input: { roomId: string; userId: number }) {
  const db = await getDb();
  if (!db) return dbUnavailable();
  const platformOwner = await isProjectOwnerUserId(input.userId);
  return db.transaction(async (tx) => {
    // The room's ownerUserId is the canonical ownership record. Do not bind deletion
    // to the owner's current school grade or a secondary membership row.
    const access = platformOwner
      ? await tx.execute(sql`SELECT id FROM chat_rooms WHERE id = ${input.roomId} FOR UPDATE`)
      : await tx.execute(sql`SELECT id FROM chat_rooms WHERE id = ${input.roomId} AND ownerUserId = ${input.userId} FOR UPDATE`);
    if (!rowsOf(access).length) return false;
    if (platformOwner) await tx.execute(sql`DELETE FROM chat_rooms WHERE id = ${input.roomId}`);
    else await tx.execute(sql`DELETE FROM chat_rooms WHERE id = ${input.roomId} AND ownerUserId = ${input.userId}`);
    return true;
  });
}

export async function requestGradeRoomCreation(input: { userId: number; grade: number; name: string }) {
  const db = await getDb();
  if (!db) return dbUnavailable();
  return db.transaction(async (tx) => {
    const user = await tx.execute(sql`SELECT id FROM users WHERE id = ${input.userId} FOR UPDATE`);
    if (!rowsOf(user).length) return null;
    const pending = await tx.execute(sql`SELECT id FROM chat_room_creation_requests
      WHERE requesterUserId = ${input.userId} AND status = 'pending' ORDER BY createdAt DESC LIMIT 1 FOR UPDATE`);
    const existing = rowsOf(pending)[0];
    if (existing) return { id: String(existing.id), pending: true as const, alreadyPending: true as const };
    const id = randomUUID();
    await tx.execute(sql`INSERT INTO chat_room_creation_requests (id, requesterUserId, grade, name, status)
      VALUES (${id}, ${input.userId}, ${input.grade}, ${input.name}, 'pending')`);
    return { id, pending: true as const, alreadyPending: false as const };
  });
}

export async function listPendingRoomCreationRequests() {
  const db = await getDb();
  if (!db) return dbUnavailable();
  const result = await db.execute(sql`SELECT q.id, q.requesterUserId, q.grade, q.name, q.createdAt, u.username, u.name AS userName, n.nickname
    FROM chat_room_creation_requests q INNER JOIN users u ON u.id = q.requesterUserId
    LEFT JOIN chat_name_reservations n ON n.userId = u.id
    WHERE q.status = 'pending' ORDER BY q.createdAt ASC LIMIT 100`);
  return rowsOf(result).map((row) => ({
    id: String(row.id), requesterUserId: Number(row.requesterUserId), grade: Number(row.grade), name: String(row.name),
    requesterName: safeDisplayName(row.username, row.userName, row.nickname, true), username: String(row.username ?? ""), createdAt: row.createdAt,
  }));
}

export async function approveRoomCreationRequest(input: { requestId: string; reviewerUserId: number }) {
  const db = await getDb();
  if (!db) return dbUnavailable();
  return db.transaction(async (tx) => {
    const result = await tx.execute(sql`SELECT requesterUserId, grade, name FROM chat_room_creation_requests
      WHERE id = ${input.requestId} AND status = 'pending' FOR UPDATE`);
    const request = rowsOf(result)[0];
    if (!request) return null;
    const room = await createRoomInTransaction(tx, { userId: Number(request.requesterUserId), grade: Number(request.grade), name: String(request.name) });
    await tx.execute(sql`UPDATE chat_room_creation_requests SET status = 'approved', createdRoomId = ${room.id},
      reviewedByUserId = ${input.reviewerUserId}, reviewedAt = NOW() WHERE id = ${input.requestId} AND status = 'pending'`);
    return { requestId: input.requestId, room };
  });
}

export async function rejectRoomCreationRequest(input: { requestId: string; reviewerUserId: number }) {
  const db = await getDb();
  if (!db) return dbUnavailable();
  return db.transaction(async (tx) => {
    const result = await tx.execute(sql`SELECT id FROM chat_room_creation_requests
      WHERE id = ${input.requestId} AND status = 'pending' FOR UPDATE`);
    if (!rowsOf(result).length) return false;
    await tx.execute(sql`UPDATE chat_room_creation_requests SET status = 'rejected', reviewedByUserId = ${input.reviewerUserId},
      reviewedAt = NOW() WHERE id = ${input.requestId} AND status = 'pending'`);
    return true;
  });
}

export async function joinGradeRoom(roomId: string, userId: number, grade: number) {
  const db = await getDb();
  if (!db) return dbUnavailable();
  await db.execute(sql`INSERT INTO chat_room_members (roomId, userId, role)
    SELECT r.id, ${userId}, 'member' FROM chat_rooms r WHERE r.id = ${roomId} AND r.grade = ${grade}
    ON DUPLICATE KEY UPDATE roomId = VALUES(roomId)`);
  const role = await roomRole(roomId, userId, grade);
  if (!role) return null;
  return { joined: true as const, role };
}

export async function leaveGradeRoom(roomId: string, userId: number, grade: number) {
  const db = await getDb();
  if (!db) return dbUnavailable();
  await db.execute(sql`DELETE m FROM chat_room_members m INNER JOIN chat_rooms r ON r.id = m.roomId
    WHERE m.roomId = ${roomId} AND m.userId = ${userId} AND r.grade = ${grade} AND m.role <> 'owner'`);
  const role = await roomRole(roomId, userId, grade);
  return { left: !role };
}

export async function getRoomMessages(input: { roomId: string; userId: number; grade: number; afterId: number }) {
  const role = await roomRole(input.roomId, input.userId, input.grade);
  const db = await getDb();
  if (!db) return dbUnavailable();
  if (!role) {
    if (!Number.isInteger(input.grade) || input.grade < 5 || input.grade > 12) return null;
    const roomResult = await db.execute(sql`SELECT grade FROM chat_rooms WHERE id = ${input.roomId} LIMIT 1`);
    const room = rowsOf(roomResult)[0];
    // Students may read rooms in other grades, but membership and sending stay grade-bound.
    if (!room || Number(room.grade) === input.grade) return null;
  }
  await db.transaction((tx) => cleanExpiredChatMessages(tx));
  const result = await db.execute(sql`SELECT m.id, m.authorUserId, m.body, m.attachmentName, m.attachmentSize, m.createdAt, u.username, u.name, n.nickname
    FROM chat_room_messages m INNER JOIN users u ON u.id = m.authorUserId
    LEFT JOIN chat_name_reservations n ON n.userId = u.id
    WHERE m.roomId = ${input.roomId} AND m.id > ${input.afterId}
    ORDER BY m.id ASC LIMIT 100`);
  return rowsOf(result).map((m) => ({
    id: Number(m.id),
    authorUserId: Number(m.authorUserId),
    authorName: safeDisplayName(m.username, m.name, m.nickname, true),
    body: m.body as string,
    attachment: m.attachmentName ? { name: m.attachmentName as string, sizeBytes: Number(m.attachmentSize ?? 0) } : null,
    createdAt: m.createdAt,
  }));
}

export async function getRoomAttachment(input: { roomId: string; messageId: number; userId: number; grade: number }) {
  if (!await roomRole(input.roomId, input.userId, input.grade)) return null;
  const db = await getDb();
  if (!db) return dbUnavailable();
  const result = await db.execute(sql`SELECT attachmentKey, attachmentName FROM chat_room_messages
    WHERE roomId = ${input.roomId} AND id = ${input.messageId} AND attachmentKey IS NOT NULL LIMIT 1`);
  const row = rowsOf(result)[0];
  return row ? { storageKey: row.attachmentKey as string, name: row.attachmentName as string } : null;
}

export async function listRoomMembers(roomId: string, userId: number, grade: number) {
  const role = await roomRole(roomId, userId, grade);
  if (!role) return null;
  const db = await getDb();
  if (!db) return dbUnavailable();
  const result = await db.execute(sql`SELECT m.userId, m.role, m.joinedAt, u.username, u.name, n.nickname
    FROM chat_room_members m INNER JOIN users u ON u.id = m.userId
    LEFT JOIN chat_name_reservations n ON n.userId = u.id
    WHERE m.roomId = ${roomId} ORDER BY FIELD(m.role, 'owner', 'moderator', 'member'), m.joinedAt ASC LIMIT 500`);
  return rowsOf(result).map((m) => ({
    userId: Number(m.userId),
    role: m.role as "owner" | "moderator" | "member",
    displayName: safeDisplayName(m.username, m.name, m.nickname, true),
    username: m.username as string | null,
    joinedAt: m.joinedAt,
  }));
}

export async function updateGradeRoom(input: { roomId: string; userId: number; grade: number; name?: string; imageKey?: string | null }) {
  const role = await roomRole(input.roomId, input.userId, input.grade);
  if (role !== "owner" && role !== "moderator") return false;
  const db = await getDb();
  if (!db) return dbUnavailable();
  if (input.name !== undefined && input.imageKey !== undefined) {
    await db.execute(sql`UPDATE chat_rooms SET name = ${input.name}, imageKey = ${input.imageKey} WHERE id = ${input.roomId}`);
  } else if (input.name !== undefined) {
    await db.execute(sql`UPDATE chat_rooms SET name = ${input.name} WHERE id = ${input.roomId}`);
  } else if (input.imageKey !== undefined) {
    await db.execute(sql`UPDATE chat_rooms SET imageKey = ${input.imageKey} WHERE id = ${input.roomId}`);
  }
  return true;
}

export async function removeRoomMember(input: { roomId: string; actorId: number; targetId: number; grade: number }) {
  if (input.actorId === input.targetId) return false;
  const db = await getDb();
  if (!db) return dbUnavailable();
  return db.transaction(async (tx) => {
    const platformOwner = await isProjectOwnerUserId(input.actorId);
    const roomResult = await tx.execute(sql`SELECT ownerUserId, grade FROM chat_rooms WHERE id = ${input.roomId} FOR UPDATE`);
    const room = rowsOf(roomResult)[0];
    if (!room || (!platformOwner && Number(room.grade) !== input.grade && Number(room.ownerUserId) !== input.actorId)) return false;
    const actorResult = platformOwner ? null : await tx.execute(sql`SELECT role FROM chat_room_members WHERE roomId = ${input.roomId} AND userId = ${input.actorId} FOR UPDATE`);
    const actorRole = platformOwner ? (Number(room.ownerUserId) === input.actorId ? "owner" : "moderator") : rowsOf(actorResult)[0]?.role;
    if (actorRole !== "owner" && actorRole !== "moderator") return false;
    const targetResult = await tx.execute(sql`SELECT role FROM chat_room_members WHERE roomId = ${input.roomId} AND userId = ${input.targetId} FOR UPDATE`);
    const targetRole = rowsOf(targetResult)[0]?.role;
    if (!targetRole || targetRole === "owner" || (actorRole === "moderator" && targetRole !== "member")) return false;
    await tx.execute(sql`DELETE FROM chat_room_members WHERE roomId = ${input.roomId} AND userId = ${input.targetId}`);
    return true;
  });
}

export async function setRoomModerator(input: { roomId: string; actorId: number; targetId: number; grade: number; moderator: boolean }) {
  const db = await getDb();
  if (!db) return dbUnavailable();
  return db.transaction(async (tx) => {
    const platformOwner = await isProjectOwnerUserId(input.actorId);
    const owner = platformOwner
      ? await tx.execute(sql`SELECT ownerUserId FROM chat_rooms WHERE id = ${input.roomId} FOR UPDATE`)
      : await tx.execute(sql`SELECT m.role FROM chat_room_members m INNER JOIN chat_rooms r ON r.id = m.roomId
        WHERE m.roomId = ${input.roomId} AND (r.grade = ${input.grade} OR r.ownerUserId = ${input.actorId})
          AND m.userId = ${input.actorId} FOR UPDATE`);
    if (platformOwner ? !rowsOf(owner).length : rowsOf(owner)[0]?.role !== "owner") return false;
    const target = await tx.execute(sql`SELECT role FROM chat_room_members WHERE roomId = ${input.roomId} AND userId = ${input.targetId} FOR UPDATE`);
    const targetRole = rowsOf(target)[0]?.role;
    if (!targetRole || targetRole === "owner") return false;
    await tx.execute(sql`UPDATE chat_room_members SET role = ${input.moderator ? "moderator" : "member"}
      WHERE roomId = ${input.roomId} AND userId = ${input.targetId}`);
    return true;
  });
}

export async function findChatUsers(query: string, currentUserId: number) {
  const db = await getDb();
  if (!db) return dbUnavailable();
  const result = await db.execute(sql`SELECT id, username, name, role FROM users WHERE id <> ${currentUserId}
    AND username IS NOT NULL AND username <> '' AND LOWER(username) LIKE ${`%${query.toLocaleLowerCase().replace(/[!%_]/g, "!$&")}%`} ESCAPE '!'
    ORDER BY username ASC LIMIT 20`);
  return rowsOf(result).map((u) => ({
    userId: Number(u.id),
    username: u.username as string,
    displayName: safeDisplayName(u.username, u.name, null),
    roleLabel: platformAccountRoleLabel(u.username, u.role),
  }));
}

export async function listChatModerators(currentUserId: number) {
  const db = await getDb();
  if (!db) return dbUnavailable();
  const result = await db.execute(sql`SELECT id, username, name, role FROM users WHERE id <> ${currentUserId}
    AND username IS NOT NULL AND username <> ''
    AND (role = 'admin' OR LOWER(username) IN ('ali', 'mbrs1_0er'))
    ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, username ASC LIMIT 50`);
  return rowsOf(result).map((u) => ({
    userId: Number(u.id),
    username: u.username as string,
    displayName: safeDisplayName(u.username, u.name, null),
    roleLabel: platformAccountRoleLabel(u.username, u.role),
  }));
}

export async function createOrGetDirectConversation(username: string, currentUserId: number) {
  const db = await getDb();
  if (!db) return dbUnavailable();
  const found = await db.execute(sql`SELECT id, username, name FROM users WHERE LOWER(username) = ${username.toLocaleLowerCase()} AND id <> ${currentUserId} LIMIT 1`);
  const target = rowsOf(found)[0];
  if (!target) return null;
  const a = Math.min(currentUserId, Number(target.id));
  const b = Math.max(currentUserId, Number(target.id));
  const pairKey = `${a}:${b}`;
  const id = randomUUID();
  await db.execute(sql`INSERT INTO direct_conversations (id, pairKey, participantAId, participantBId)
    VALUES (${id}, ${pairKey}, ${a}, ${b}) ON DUPLICATE KEY UPDATE pairKey = VALUES(pairKey)`);
  const existing = await db.execute(sql`SELECT id FROM direct_conversations WHERE pairKey = ${pairKey} LIMIT 1`);
  return { id: String(rowsOf(existing)[0]?.id), user: {
    userId: Number(target.id), username: target.username as string,
    displayName: safeDisplayName(target.username, target.name, null),
  } };
}

export async function listDirectConversations(userId: number) {
  const db = await getDb();
  if (!db) return dbUnavailable();
  const result = await db.execute(sql`SELECT c.id, c.createdAt,
    CASE WHEN c.participantAId = ${userId} THEN ub.id ELSE ua.id END AS otherUserId,
    CASE WHEN c.participantAId = ${userId} THEN ub.username ELSE ua.username END AS otherUsername,
    CASE WHEN c.participantAId = ${userId} THEN ub.name ELSE ua.name END AS otherName,
    (SELECT dm.body FROM direct_messages dm WHERE dm.conversationId = c.id ORDER BY dm.id DESC LIMIT 1) AS lastMessage,
    (SELECT dm.id FROM direct_messages dm WHERE dm.conversationId = c.id ORDER BY dm.id DESC LIMIT 1) AS lastMessageId
    FROM direct_conversations c INNER JOIN users ua ON ua.id = c.participantAId INNER JOIN users ub ON ub.id = c.participantBId
    WHERE c.participantAId = ${userId} OR c.participantBId = ${userId}
    ORDER BY COALESCE((SELECT MAX(dm.createdAt) FROM direct_messages dm WHERE dm.conversationId = c.id), c.createdAt) DESC LIMIT 50`);
  return rowsOf(result).map((c) => ({
    id: String(c.id), userId: Number(c.otherUserId), username: String(c.otherUsername ?? ""),
    displayName: safeDisplayName(c.otherUsername, c.otherName, null),
    lastMessage: c.lastMessage as string | null, lastMessageId: c.lastMessageId == null ? 0 : Number(c.lastMessageId),
  }));
}

export async function isDirectParticipant(conversationId: string, userId: number) {
  const db = await getDb();
  if (!db) return false;
  const result = await db.execute(sql`SELECT id FROM direct_conversations WHERE id = ${conversationId}
    AND (participantAId = ${userId} OR participantBId = ${userId}) LIMIT 1`);
  return rowsOf(result).length > 0;
}

export async function isDirectConversationWithPlatformModerator(conversationId: string, userId: number) {
  const db = await getDb();
  if (!db) return false;
  const result = await db.execute(sql`SELECT target.id FROM direct_conversations c
    INNER JOIN users target ON target.id = CASE WHEN c.participantAId = ${userId} THEN c.participantBId ELSE c.participantAId END
    WHERE c.id = ${conversationId} AND (target.role = 'admin' OR LOWER(target.username) IN ('ali', 'mbrs1_0er')) LIMIT 1`);
  return rowsOf(result).length > 0;
}

export async function getDirectMessages(input: { conversationId: string; userId: number; afterId: number }) {
  if (!await isDirectParticipant(input.conversationId, input.userId)) return null;
  const db = await getDb();
  if (!db) return dbUnavailable();
  await db.transaction((tx) => cleanExpiredChatMessages(tx));
  const result = await db.execute(sql`SELECT m.id, m.authorUserId, m.body, m.voiceMime, m.voiceSize, m.voiceDurationMs, m.createdAt, u.username, u.name, n.nickname
    FROM direct_messages m INNER JOIN users u ON u.id = m.authorUserId
    LEFT JOIN chat_name_reservations n ON n.userId = u.id
    WHERE m.conversationId = ${input.conversationId} AND m.id > ${input.afterId}
    ORDER BY m.id ASC LIMIT 100`);
  return rowsOf(result).map((m) => ({
    id: Number(m.id), authorUserId: Number(m.authorUserId),
    authorName: safeDisplayName(m.username, m.name, m.nickname, false), body: m.body as string,
    voice: m.voiceMime ? { mime: m.voiceMime as string, sizeBytes: Number(m.voiceSize ?? 0), durationMs: Number(m.voiceDurationMs ?? 0) } : null,
    createdAt: m.createdAt,
  }));
}

export async function getDirectVoice(input: { conversationId: string; messageId: number; userId: number }) {
  if (!await isDirectParticipant(input.conversationId, input.userId)) return null;
  const db = await getDb();
  if (!db) return dbUnavailable();
  const result = await db.execute(sql`SELECT voiceKey, voiceMime FROM direct_messages
    WHERE conversationId = ${input.conversationId} AND id = ${input.messageId} AND voiceKey IS NOT NULL LIMIT 1`);
  const row = rowsOf(result)[0];
  return row ? { storageKey: row.voiceKey as string, mime: row.voiceMime as string } : null;
}

export async function addRoomMessage(input: { roomId: string; userId: number; grade: number; body: string; attachment?: { storageKey: string; name: string; sizeBytes: number } }) {
  const db = await getDb();
  if (!db) return dbUnavailable();
  return db.transaction(async (tx) => {
    const platformOwner = await isProjectOwnerUserId(input.userId);
    const access = platformOwner
      ? await tx.execute(sql`SELECT ownerUserId FROM chat_rooms WHERE id = ${input.roomId} FOR UPDATE`)
      : await tx.execute(sql`SELECT m.role FROM chat_room_members m INNER JOIN chat_rooms r ON r.id = m.roomId
        WHERE m.roomId = ${input.roomId} AND m.userId = ${input.userId}
          AND (r.grade = ${input.grade} OR r.ownerUserId = ${input.userId}) FOR UPDATE`);
    if (!rowsOf(access).length) return null;
    await cleanExpiredChatMessages(tx);
    const result = await tx.execute(sql`INSERT INTO chat_room_messages (roomId, authorUserId, body, attachmentKey, attachmentName, attachmentSize)
      VALUES (${input.roomId}, ${input.userId}, ${input.body}, ${input.attachment?.storageKey ?? null}, ${input.attachment?.name ?? null}, ${input.attachment?.sizeBytes ?? null})`);
    return { id: Number((result as any)?.[0]?.insertId ?? 0) };
  });
}

export async function addDirectMessage(input: { conversationId: string; userId: number; body: string; voice?: { storageKey: string; mime: string; sizeBytes: number; durationMs: number } }) {
  const db = await getDb();
  if (!db) return dbUnavailable();
  return db.transaction(async (tx) => {
    const access = await tx.execute(sql`SELECT id FROM direct_conversations WHERE id = ${input.conversationId}
      AND (participantAId = ${input.userId} OR participantBId = ${input.userId}) FOR UPDATE`);
    if (!rowsOf(access).length) return null;
    await cleanExpiredChatMessages(tx);
    const result = await tx.execute(sql`INSERT INTO direct_messages (conversationId, authorUserId, body, voiceKey, voiceMime, voiceSize, voiceDurationMs)
      VALUES (${input.conversationId}, ${input.userId}, ${input.body}, ${input.voice?.storageKey ?? null}, ${input.voice?.mime ?? null}, ${input.voice?.sizeBytes ?? null}, ${input.voice?.durationMs ?? null})`);
    return { id: Number((result as any)?.[0]?.insertId ?? 0) };
  });
}


export async function loadStudyAssistantHistory(userId: number, bookId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.execute(sql`SELECT role, content FROM study_assistant_messages
    WHERE ownerUserId = ${userId} AND bookId = ${bookId} ORDER BY id DESC LIMIT 100`);
  return rowsOf(result).reverse().map((row) => ({ role: row.role as "user" | "assistant", content: String(row.content) }));
}

export async function saveStudyAssistantExchange(input: { userId: number; bookId: string; grade: number; subject: string; question: string; answer: string }) {
  const db = await getDb();
  if (!db) return dbUnavailable();
  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM users WHERE id = ${input.userId} FOR UPDATE`);
    await tx.execute(sql`INSERT INTO study_assistant_messages (ownerUserId, bookId, grade, subject, role, content)
      VALUES (${input.userId}, ${input.bookId}, ${input.grade}, ${input.subject}, 'user', ${input.question}),
      (${input.userId}, ${input.bookId}, ${input.grade}, ${input.subject}, 'assistant', ${input.answer})`);
    await tx.execute(sql`DELETE FROM study_assistant_messages
      WHERE ownerUserId = ${input.userId} AND id NOT IN (
        SELECT id FROM (
          SELECT id FROM study_assistant_messages WHERE ownerUserId = ${input.userId}
          ORDER BY id DESC LIMIT 1000
        ) AS retained_assistant_history
      )`);
  });
}
