export const PLATFORM_OWNER_USERNAMES = ["ali", "mbrs1_0er"] as const;
export const FIRST_ADMIN_USERNAME = "midaverse_ai";
export const FIRST_ADMIN_DISPLAY_NAME = "꧁༺♛ 𝑴𝑰𝑫𝑨𝑽𝑬𝑹𝑺𝑬 𝑨𝑰 ♛༻꧂";
export const FIRST_ADMIN_LABEL = "مشرف أول";

export const PLATFORM_OWNER_GROUP_NAMES: Readonly<Record<string, string>> = Object.freeze({
  mbrs1_0er: "꧁༒♛ 𝐌𝐛𝐫𝐒𝟏_𝟎𝐞𝐫 ♛༒꧂",
  ali: "꧁༒♛ 𝐚𝐥𝐢 ♛༒꧂",
});

export function normalizePlatformUsername(username: string | null | undefined): string {
  return username?.trim().normalize("NFKC").toLocaleLowerCase() ?? "";
}

export function isPlatformOwnerUsername(username: string | null | undefined): boolean {
  return PLATFORM_OWNER_USERNAMES.includes(normalizePlatformUsername(username) as (typeof PLATFORM_OWNER_USERNAMES)[number]);
}

export function platformAccountRoleLabel(username: string | null | undefined, role: string | null | undefined): string | null {
  if (normalizePlatformUsername(username) === FIRST_ADMIN_USERNAME && role === "admin") return FIRST_ADMIN_LABEL;
  if (role === "admin") return "مشرف المنصة";
  if (isPlatformOwnerUsername(username)) return "مالك المنصة";
  return null;
}

export function platformRoomRole(platformOwner: boolean, userId: number, roomOwnerUserId: number): "owner" | "moderator" | null {
  if (!platformOwner) return null;
  return userId === roomOwnerUserId ? "owner" : "moderator";
}
