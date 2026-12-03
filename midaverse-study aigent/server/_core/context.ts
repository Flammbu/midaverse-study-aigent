import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { parse } from "cookie";
import { createHash } from "node:crypto";
import { getStudentUserForSession } from "../db";
export const STUDENT_SESSION_COOKIE = "midaverse_student_session";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
  studentSessionHash: string | null;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;
  let studentSessionHash: string | null = null;
  try {
    const rawToken = parse(opts.req.headers.cookie ?? "")[STUDENT_SESSION_COOKIE];
    if (rawToken && /^[a-f0-9]{64}$/.test(rawToken)) {
      studentSessionHash = createHash("sha256").update(rawToken).digest("hex");
      user = await getStudentUserForSession(studentSessionHash) ?? null;
    }
  } catch {
    user = null;
    studentSessionHash = null;
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
    studentSessionHash,
  };
}
