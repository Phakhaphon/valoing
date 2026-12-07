import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export class PartyInviteEncryptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PartyInviteEncryptionError";
  }
}

function getEncryptionKey() {
  const encoded = process.env.PARTY_INVITE_ENCRYPTION_KEY;
  if (!encoded) {
    throw new PartyInviteEncryptionError(
      "ตั้งค่า PARTY_INVITE_ENCRYPTION_KEY ฝั่ง Server ก่อนจัดการ Riot Invite",
    );
  }

  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32 || key.toString("base64") !== encoded) {
    throw new PartyInviteEncryptionError(
      "PARTY_INVITE_ENCRYPTION_KEY ต้องเป็น Base64 ที่เข้ารหัสข้อมูล 32 bytes",
    );
  }

  return key;
}

export function encryptPartyInvite(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);

  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(":");
}

export function decryptPartyInvite(value: string) {
  const [version, encodedIv, encodedTag, encodedCiphertext, ...extra] = value.split(":");
  if (
    version !== "v1" ||
    !encodedIv ||
    !encodedTag ||
    !encodedCiphertext ||
    extra.length > 0
  ) {
    throw new PartyInviteEncryptionError("รูปแบบ Riot Invite ที่เข้ารหัสไม่ถูกต้อง");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(encodedIv, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(encodedTag, "base64url"));

  try {
    return Buffer.concat([
      decipher.update(Buffer.from(encodedCiphertext, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new PartyInviteEncryptionError(
      "ถอดรหัส Riot Invite ไม่สำเร็จ กรุณาตรวจสอบ Encryption Key ของ Server",
    );
  }
}
