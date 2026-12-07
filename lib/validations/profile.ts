import { z } from "zod";

export const roleIds = ["duelist", "controller", "initiator", "sentinel"] as const;
export const rankTiers = [
  "Iron 1", "Iron 2", "Iron 3",
  "Bronze 1", "Bronze 2", "Bronze 3",
  "Silver 1", "Silver 2", "Silver 3",
  "Gold 1", "Gold 2", "Gold 3",
  "Platinum 1", "Platinum 2", "Platinum 3",
  "Diamond 1", "Diamond 2", "Diamond 3",
  "Ascendant 1", "Ascendant 2", "Ascendant 3",
  "Immortal 1", "Immortal 2", "Immortal 3", "Radiant",
] as const;

export function isRankTier(value: string): value is (typeof rankTiers)[number] {
  return (rankTiers as readonly string[]).includes(value);
}

export const profileSchema = z
  .object({
    mainRole: z.enum(roleIds),
    secondaryRole: z.union([z.enum(roleIds), z.literal("")]),
    tertiaryRole: z.union([z.enum(roleIds), z.literal("")]),
    rankTier: z.enum(rankTiers),
    kda: z.string().trim().regex(/^\d+(?:\.\d{1,2})?$/).transform(Number).pipe(z.number().min(0).max(20)),
  })
  .refine((profile) => !profile.secondaryRole || profile.mainRole !== profile.secondaryRole, {
    path: ["secondaryRole"],
    message: "Main Role และ Secondary Role ต้องไม่ซ้ำกัน",
  })
  .refine(
    (profile) => !profile.tertiaryRole ||
      (profile.tertiaryRole !== profile.mainRole &&
        (!profile.secondaryRole || profile.tertiaryRole !== profile.secondaryRole)),
    {
      path: ["tertiaryRole"],
      message: "บทบาทที่เล่นได้เพิ่มเติมต้องไม่ซ้ำกับบทบาทหลักหรือรอง",
    },
  );
