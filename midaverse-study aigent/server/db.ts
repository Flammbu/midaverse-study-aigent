import { and, asc, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertStudyFile, InsertUser, studentActivityCompletions, studentSessions, studyFiles, StudyFile, users } from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    throw new Error("Database is not available");
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function recordVerifiedActivityCompletion(userId: number, grade: number, activityId: string, points: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.insert(studentActivityCompletions).values({ userId, grade, activityId, points })
    .onDuplicateKeyUpdate({ set: { points } });
}

export async function getGradeLeaderboard(grade: number, viewerUserId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select({
    userId: users.id,
    username: users.username,
    points: sql<number>`SUM(${studentActivityCompletions.points})`.mapWith(Number),
    activityCount: sql<number>`COUNT(${studentActivityCompletions.id})`.mapWith(Number),
  }).from(studentActivityCompletions)
    .innerJoin(users, eq(studentActivityCompletions.userId, users.id))
    .where(eq(studentActivityCompletions.grade, grade))
    .groupBy(users.id, users.username)
    .orderBy(desc(sql`SUM(${studentActivityCompletions.points})`), asc(users.username))
    .limit(50);
  const entries = rows.map((row, index) => ({
    rank: index + 1,
    isCurrentUser: row.userId === viewerUserId,
    username: row.username ?? "طالب",
    points: row.points,
    activityCount: row.activityCount,
  }));
  const ownRows = await db.select({
    points: sql<number>`SUM(${studentActivityCompletions.points})`.mapWith(Number),
    activityCount: sql<number>`COUNT(${studentActivityCompletions.id})`.mapWith(Number),
  }).from(studentActivityCompletions)
    .where(and(eq(studentActivityCompletions.grade, grade), eq(studentActivityCompletions.userId, viewerUserId)))
    .groupBy(studentActivityCompletions.userId)
    .limit(1);
  const ownEntry = entries.find((entry) => entry.isCurrentUser);
  return {
    entries,
    self: {
      rank: ownEntry?.rank ?? null,
      points: ownRows[0]?.points ?? 0,
      activityCount: ownRows[0]?.activityCount ?? 0,
    },
  };
}

export async function getPasswordUserByUsername(username: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select().from(users).where(eq(users.username, username)).limit(1);
  return rows[0];
}

export const MAX_STUDENT_ACCOUNTS = 10_000;

/** Count-and-create under a MySQL advisory lock so parallel registrations cannot pass the cap. */
export async function createPasswordUser(input: {
  openId: string;
  username: string;
  passwordHash: string;
  schoolName: string | null;
  grade: number | null;
  name?: string;
  role?: "user" | "admin";
}) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.transaction(async (tx) => {
    const lockResult = await tx.execute(sql`SELECT GET_LOCK('midaverse:student-account-cap', 10) AS acquired`);
    const lockRows = Array.isArray(lockResult) && Array.isArray(lockResult[0]) ? lockResult[0] as { acquired: number | string | null }[] : [];
    if (Number(lockRows[0]?.acquired) !== 1) throw new Error("Unable to acquire student-account capacity lock");
    try {
      const countResult = await tx.execute(sql`SELECT COUNT(*) AS total FROM users WHERE loginMethod = 'username-password' AND role <> 'admin'`);
      const countRows = Array.isArray(countResult) && Array.isArray(countResult[0]) ? countResult[0] as { total: number | string }[] : [];
      if (Number(countRows[0]?.total ?? 0) >= MAX_STUDENT_ACCOUNTS) return null;
      const rows = await tx.insert(users).values({
        openId: input.openId, name: input.name ?? input.username, username: input.username,
        passwordHash: input.passwordHash, schoolName: input.schoolName, grade: input.grade,
        loginMethod: "username-password", lastSignedIn: new Date(), role: input.role ?? "user",
      }).$returningId();
      return rows[0]?.id ?? null;
    } finally {
      await tx.execute(sql`SELECT RELEASE_LOCK('midaverse:student-account-cap')`);
    }
  });
}

export async function saveStudentSession(tokenHash: string, userId: number, expiresAt: Date) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.insert(studentSessions).values({ tokenHash, userId, expiresAt });
}

export async function getStudentUserForSession(tokenHash: string) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select({ user: users }).from(studentSessions)
    .innerJoin(users, eq(studentSessions.userId, users.id))
    .where(and(eq(studentSessions.tokenHash, tokenHash), gt(studentSessions.expiresAt, new Date())))
    .limit(1);
  return rows[0]?.user;
}

export async function deleteStudentSession(tokenHash: string) {
  const db = await getDb();
  if (!db) return;
  await db.delete(studentSessions).where(eq(studentSessions.tokenHash, tokenHash));
}

export async function createStudyFile(record: InsertStudyFile): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.insert(studyFiles).values(record);
}

export async function listStudyFilesForUser(ownerUserId: number): Promise<StudyFile[]> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.select().from(studyFiles)
    .where(and(eq(studyFiles.ownerUserId, ownerUserId), isNull(studyFiles.hiddenAt)))
    .orderBy(desc(studyFiles.createdAt));
}

export async function getStudyFileForUser(id: string, ownerUserId: number): Promise<StudyFile | undefined> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select().from(studyFiles)
    .where(and(eq(studyFiles.id, id), eq(studyFiles.ownerUserId, ownerUserId), isNull(studyFiles.hiddenAt)))
    .limit(1);
  return rows[0];
}

export async function hideStudyFileForUser(id: string, ownerUserId: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(studyFiles).set({ hiddenAt: new Date() })
    .where(and(eq(studyFiles.id, id), eq(studyFiles.ownerUserId, ownerUserId), isNull(studyFiles.hiddenAt)));
}

let lastUsageLedgerCleanupAt = 0;
const USAGE_LEDGER_CLEANUP_INTERVAL_MS = 60 * 1000;
type DurableQuotaRequest = { key: string; limit: number; windowMs: number; amount?: number };
class DurableQuotaReservationDenied extends Error {
  constructor(readonly quotaKey: string) { super(`Durable quota exceeded: ${quotaKey}`); }
}

/** Atomically reserve units in a durable shared fixed-window quota. */
export async function chargeDurableQuota(key: string, limit: number, windowMs: number, amount = 1): Promise<boolean> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(amount) || amount < 1 || amount > limit) return false;
  const now = new Date();
  const cutoff = new Date(now.getTime() - windowMs);
  // Keep permanent study-file and chat-media cap reservations durable; other quotas expire after their window.
  // A distributed MySQL advisory lock lets one instance prune a larger bounded batch per minute.
  if (now.getTime() - lastUsageLedgerCleanupAt >= USAGE_LEDGER_CLEANUP_INTERVAL_MS) {
    lastUsageLedgerCleanupAt = now.getTime();
    await db.transaction(async (tx) => {
      const lock = await tx.execute(sql`SELECT GET_LOCK('midaverse:usage-ledger-cleanup', 0) AS acquired`);
      const lockRows = Array.isArray(lock) && Array.isArray(lock[0]) ? lock[0] as { acquired: number | string | null }[] : [];
      if (Number(lockRows[0]?.acquired) !== 1) return;
      try {
        await tx.execute(sql`DELETE FROM usage_ledger WHERE quotaKey NOT LIKE 'files:%'
          AND quotaKey NOT LIKE 'chat-media:lifetime:%'
          AND windowStartedAt < ${new Date(now.getTime() - 48 * 60 * 60 * 1000)} LIMIT 5000`);
      } finally {
        await tx.execute(sql`SELECT RELEASE_LOCK('midaverse:usage-ledger-cleanup')`);
      }
    });
  }
  const result = await db.execute(sql`INSERT INTO usage_ledger (quotaKey, windowStartedAt, count) VALUES (${key}, ${now}, ${amount})
    ON DUPLICATE KEY UPDATE
      updatedAt = IF(windowStartedAt < ${cutoff} OR count + ${amount} <= ${limit}, CURRENT_TIMESTAMP, updatedAt),
      count = IF(windowStartedAt < ${cutoff}, ${amount}, IF(count + ${amount} <= ${limit}, count + ${amount}, count)),
      windowStartedAt = IF(windowStartedAt < ${cutoff}, ${now}, windowStartedAt)`);
  const header = Array.isArray(result) ? result[0] as { affectedRows?: number } | undefined : undefined;
  return Number(header?.affectedRows ?? 0) > 0;
}

/** Reserve all related counters in one transaction so partial media quotas cannot leak. */
export async function chargeDurableQuotasAtomically(requests: DurableQuotaRequest[]): Promise<{ allowed: true } | { allowed: false; quotaKey: string }> {
  const invalid = requests.find(({ key, limit, windowMs, amount = 1 }) =>
    !key || key.length > 191 || !Number.isSafeInteger(limit) || limit < 1 ||
    !Number.isSafeInteger(windowMs) || windowMs < 1 || !Number.isSafeInteger(amount) || amount < 1 || amount > limit);
  if (invalid) return { allowed: false, quotaKey: invalid.key };
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const now = new Date();
  try {
    await db.transaction(async (tx) => {
      for (const { key, limit, windowMs, amount = 1 } of requests) {
        const cutoff = new Date(now.getTime() - windowMs);
        const result = await tx.execute(sql`INSERT INTO usage_ledger (quotaKey, windowStartedAt, count)
          VALUES (${key}, ${now}, ${amount})
          ON DUPLICATE KEY UPDATE
            updatedAt = IF(windowStartedAt < ${cutoff} OR count + ${amount} <= ${limit}, CURRENT_TIMESTAMP, updatedAt),
            count = IF(windowStartedAt < ${cutoff}, ${amount}, IF(count + ${amount} <= ${limit}, count + ${amount}, count)),
            windowStartedAt = IF(windowStartedAt < ${cutoff}, ${now}, windowStartedAt)`);
        const header = Array.isArray(result) ? result[0] as { affectedRows?: number } | undefined : undefined;
        if (Number(header?.affectedRows ?? 0) === 0) throw new DurableQuotaReservationDenied(key);
      }
    });
    return { allowed: true };
  } catch (error) {
    if (error instanceof DurableQuotaReservationDenied) return { allowed: false, quotaKey: error.quotaKey };
    throw error;
  }
}

export async function getFileUsage(ownerUserId?: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const whereClause = ownerUserId === undefined ? sql`` : sql` WHERE ownerUserId = ${ownerUserId}`;
  const result = await db.execute(sql`SELECT COUNT(*) AS files, COALESCE(SUM(sizeBytes),0) AS bytes FROM study_files${whereClause}`) as unknown as [{ files: number | string; bytes: number | string }[], unknown];
  const row = Array.isArray(result) && Array.isArray(result[0]) ? result[0][0] : undefined;
  return { files: Number(row?.files ?? 0), bytes: Number(row?.bytes ?? 0) };
}
