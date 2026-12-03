import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from "node:crypto";

const KEY_LENGTH = 64;
const scrypt = (password: string, salt: Buffer) => new Promise<Buffer>((resolve, reject) => {
  scryptCallback(password, salt, KEY_LENGTH, (error, derivedKey) => error ? reject(error) : resolve(derivedKey as Buffer));
});

export async function hashStudentPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt);
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
}

export async function verifyStudentPassword(password: string, stored: string | null): Promise<boolean> {
  const parts = stored?.split("$");
  if (parts?.length !== 3 || parts[0] !== "scrypt" || !/^[a-f0-9]{32}$/.test(parts[1]) || !/^[a-f0-9]{128}$/.test(parts[2])) {
    const dummySalt = Buffer.alloc(16, 7);
    await scrypt(password, dummySalt);
    return false;
  }
  const actual = await scrypt(password, Buffer.from(parts[1], "hex"));
  const expected = Buffer.from(parts[2], "hex");
  return timingSafeEqual(actual, expected);
}

export function newStudentSessionToken(): string {
  return randomBytes(32).toString("hex");
}

export function hashStudentSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
