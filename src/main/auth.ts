import { constants } from "node:fs";
import { createHash } from "node:crypto";
import { copyFile, readdir, rm } from "node:fs/promises";
import { relative, resolve, sep, join } from "node:path";
import type { LocalAccount, RenameLocalAccountResult } from "../shared/types";
import { getInstances, getPaths, readJson, writeJson } from "./store";

const LOCAL_NAME_PATTERN = /^[A-Za-z0-9_]{3,16}$/;

function formatUuidForWorldFile(value: string): string {
  return value.replace(/^(\\w{8})(\\w{4})(\\w{4})(\\w{4})(\\w{12})$/, "$1-$2-$3-$4-$5");
}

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
  if (await getLocalAccount()) {
    throw new Error("A Local Account already exists on this device. Rename or remove the current profile instead.");
  }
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

export async function renameLocalAccount(value: string): Promise<RenameLocalAccountResult> {
  const saved = await getLocalAccount();
  if (!saved) throw new Error("Create a Local Account before changing its name.");
  const name = validateLocalName(value);
  const nextId = createOfflineUuid(name);
  if (nextId === saved.id) {
    return { account: saved, scannedWorlds: 0, migratedFiles: 0, skippedExistingFiles: 0 };
  }

  const account: LocalAccount = {
    id: nextId, name, type: "local", createdAt: saved.createdAt
  };
  const instances = await getInstances();
  const instanceRoot = resolve(getPaths().instances);
  const dataDirectories = ["playerdata", "stats", "advancements"] as const;
  const copiedDestinations: string[] = [];
  let scannedWorlds = 0;
  let migratedFiles = 0;
  let skippedExistingFiles = 0;

  try {
    for (const instance of instances) {
      const gameDirectory = resolve(instance.gameDirectory);
      const relativeGamePath = relative(instanceRoot, gameDirectory);
      if (!relativeGamePath || relativeGamePath.startsWith("..") || relativeGamePath.split(sep).includes("..")) {
        continue;
      }

      let worlds;
      try {
        worlds = await readdir(join(gameDirectory, "saves"), { withFileTypes: true });
      } catch {
        continue;
      }

      for (const world of worlds) {
        if (!world.isDirectory()) continue;
        scannedWorlds += 1;
        for (const folderName of dataDirectories) {
          const directory = join(gameDirectory, "saves", world.name, folderName);
          let files;
          try {
            files = await readdir(directory, { withFileTypes: true });
          } catch {
            continue;
          }

          const extension = folderName === "playerdata" ? ".dat" : ".json";
          const previousFileIds = [saved.id, formatUuidForWorldFile(saved.id)];
          const nextFileIds = [formatUuidForWorldFile(nextId), nextId];
          const source = files.find((entry) => entry.isFile() && previousFileIds.some((id) => entry.name === `${id}${extension}`));
          if (!source) continue;
          if (files.some((entry) => entry.isFile() && nextFileIds.some((id) => entry.name === `${id}${extension}`))) {
            skippedExistingFiles += 1;
            continue;
          }

          const sourcePath = join(directory, source.name);
          const targetPath = join(directory, `${formatUuidForWorldFile(nextId)}${extension}`);
          try {
            await copyFile(sourcePath, targetPath, constants.COPYFILE_EXCL);
            copiedDestinations.push(targetPath);
            migratedFiles += 1;
          } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "EEXIST") {
              skippedExistingFiles += 1;
              continue;
            }
            throw error;
          }
        }
      }
    }

    await writeJson(getPaths().accountFile, account);
    return { account, scannedWorlds, migratedFiles, skippedExistingFiles };
  } catch (error) {
    await Promise.all(copiedDestinations.map((path) => rm(path, { force: true }).catch(() => undefined)));
    throw error;
  }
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
