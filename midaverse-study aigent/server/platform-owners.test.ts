import { describe, expect, it } from "vitest";
import {
  FIRST_ADMIN_DISPLAY_NAME,
  FIRST_ADMIN_LABEL,
  FIRST_ADMIN_USERNAME,
  PLATFORM_OWNER_GROUP_NAMES,
  isPlatformOwnerUsername,
  normalizePlatformUsername,
  platformAccountRoleLabel,
  platformRoomRole,
} from "../shared/platform-owners";

describe("platform owner identity", () => {
  it("normalizes the established owner accounts", () => {
    expect(isPlatformOwnerUsername("MbrS1_0er")).toBe(true);
    expect(isPlatformOwnerUsername("  ali ")).toBe(true);
    expect(isPlatformOwnerUsername("midaverse_ai")).toBe(false);
  });

  it("keeps the approved first-admin identity and separate role label", () => {
    expect(FIRST_ADMIN_USERNAME).toBe("midaverse_ai");
    expect(FIRST_ADMIN_DISPLAY_NAME).toBe("꧁༺♛ 𝑴𝑰𝑫𝑨𝑽𝑬𝑹𝑺𝑬 𝑨𝑰 ♛༻꧂");
    expect(FIRST_ADMIN_LABEL).toBe("مشرف أول");
    expect(PLATFORM_OWNER_GROUP_NAMES[FIRST_ADMIN_USERNAME]).toBeUndefined();
  });

  it("normalizes compatibility characters before checking existing owner names", () => {
    expect(normalizePlatformUsername("ＡＬＩ")).toBe("ali");
    expect(isPlatformOwnerUsername("ＡＬＩ")).toBe(true);
    expect(isPlatformOwnerUsername("mbrs1_0er-not-owner")).toBe(false);
  });

  it("labels the first admin as a moderator without implying a linked grade", () => {
    expect(platformAccountRoleLabel(FIRST_ADMIN_USERNAME, "admin")).toBe(FIRST_ADMIN_LABEL);
    expect(platformAccountRoleLabel("another_admin", "admin")).toBe("مشرف المنصة");
    expect(platformAccountRoleLabel("student", "user")).toBeNull();
  });

  it("grants platform owners access to rooms across grades while keeping room ownership distinct", () => {
    expect(platformRoomRole(true, 40, 20)).toBe("moderator");
    expect(platformRoomRole(true, 40, 40)).toBe("owner");
    expect(platformRoomRole(false, 40, 20)).toBeNull();
  });
});
