import { createHash } from "node:crypto";
import type { LocalAccount } from "../shared/types";
import { getPaths, readJson, writeJson } from "./store";

const LOCAL_NAME_PATTERN = /^[A-Za-z0-9_]{3,16}$/;

function validateLocalName(value: string): string {
  const name = String(value ?? "").trim();
  if (!LOCAL_NAME_PATTERN.test(name)) {
    throw new Error("Minecraft names must be 3–16 characters and use only letters, numbers, or underscores.");
  }
  return name;
}

/**
 * Java's offline profile UUID:
 * UUID.nameUUIDFromBytes(("OfflinePlayer:" + name).getBytes(UTF_8))
 */
export function createOfflineUuid(name: string): string {
  const digest = createHash("md5")
    .update(`OfflinePlayer:${name}`, "utf8")
    .digest();

  // Match java.util.UUID.nameUUIDFromBytes (version 3, RFC 4122 variant).
  digest[6] = (digest[6] & 0x0f) | 0x30;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  return digest.toString("hex");
}

export async function createLocalAccount(value: string): Promise<LocalAccount> {
  const name = validateLocalName(value);
  const account: LocalAccount = {
    id: createOfflineUuid(name),
    name,
    type: "local",
    createdAt: new Date().toISOString()
  };

  await writeJson(getPaths().accountFile, account);
  return account;
}

export async function renameLocalAccount(value: string): Promise<LocalAccount> {
  const saved = await getLocalAccount();
  if (!saved) throw new Error("Create a Local Account before changing its name.");
  const name = validateLocalName(value);
  const account: LocalAccount = {
    id: createOfflineUuid(name), name, type: "local", createdAt: saved.createdAt
  };
  await writeJson(getPaths().accountFile, account);
  return account;
}

export async function getLocalAccount(): Promise<LocalAccount | null> {
  const saved = await readJson<Record<string, unknown> | null>(
    getPaths().accountFile,
    null
  );
  if (!saved || typeof saved.name !== "string") return null;

  // Upgrade a previously saved Microsoft profile to a local profile.
  // Any old encrypted token is discarded when the migrated record is written.
  try {
    const name = validateLocalName(saved.name);
    const account: LocalAccount = {
      id: createOfflineUuid(name),
      name,
      type: "local",
      createdAt: typeof saved.createdAt === "string"
        ? saved.createdAt
        : new Date().toISOString()
    };

    if (
      saved.type !== "local" ||
      saved.id !== account.id ||
      "encryptedAccessToken" in saved
    ) {
      await writeJson(getPaths().accountFile, account);
    }

    return account;
  } catch {
    return null;
  }
}

export async function signOut(): Promise<void> {
  await writeJson<null>(getPaths().accountFile, null);
}
