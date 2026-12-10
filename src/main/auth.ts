import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, readdir, rm } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import type { LaunchAccount, LocalAccount, RenameLocalAccountResult } from "../shared/types";
import { getInstances, getPaths, readJson, writeJson } from "./store";

const LOCAL_NAME_PATTERN = /^[A-Za-z0-9_]{3,16}$/;

interface AccountDatabase {
  accounts: LocalAccount[];
  activeAccountId: string | null;
}

let cachedDatabase: AccountDatabase | null = null;
let databaseLoadPromise: Promise<AccountDatabase> | null = null;

function validateLocalName(value: string): string {
  const name = String(value ?? "").trim();
  if (!LOCAL_NAME_PATTERN.test(name)) {
    throw new Error("Minecraft names must be 3–16 characters and use only letters, numbers, or underscores.");
  }
  return name;
}

/** Match Java UUID.nameUUIDFromBytes for OfflinePlayer:<name>. */
export function createOfflineUuid(name: string): string {
  const digest = createHash("md5").update("OfflinePlayer:" + name, "utf8").digest();
  digest[6] = (digest[6] & 0x0f) | 0x30;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  return digest.toString("hex");
}

function formatUuidForWorldFile(value: string): string {
  return value.replace(/^(\w{8})(\w{4})(\w{4})(\w{4})(\w{12})$/, "$1-$2-$3-$4-$5");
}

function buildLocalAccount(nameValue: string, createdAtValue?: unknown): LocalAccount {
  const name = validateLocalName(nameValue);
  return {
    id: createOfflineUuid(name),
    name,
    type: "local",
    createdAt: typeof createdAtValue === "string" ? createdAtValue : new Date().toISOString()
  };
}

async function saveDatabase(database: AccountDatabase): Promise<void> {
  await writeJson(getPaths().accountsFile, database);
  cachedDatabase = database;
}

/**
 * Load and sanitize the account database. Older builds could store Microsoft
 * profiles and encrypted tokens here; those profiles are converted to local
 * offline profiles by name and every token field is discarded.
 */
async function readDatabaseFromDisk(): Promise<AccountDatabase> {
  const paths = getPaths();
  const saved = await readJson<unknown>(paths.accountsFile, null);

  if (saved && typeof saved === "object" && Array.isArray((saved as { accounts?: unknown }).accounts)) {
    const source = saved as { accounts: unknown[]; activeAccountId?: unknown };
    const accounts: LocalAccount[] = [];
    const oldToNewId = new Map<string, string>();

    for (const item of source.accounts) {
      if (!item || typeof item !== "object") continue;
      const candidate = item as Record<string, unknown>;
      if (typeof candidate.name !== "string") continue;
      if (candidate.type !== "local" && candidate.type !== "microsoft") continue;
      try {
        const account = buildLocalAccount(candidate.name, candidate.createdAt);
        if (!accounts.some((entry) => entry.id === account.id)) accounts.push(account);
        if (typeof candidate.id === "string") oldToNewId.set(candidate.id, account.id);
      } catch {
        // Invalid or non-Minecraft account names are discarded during migration.
      }
    }

    const activeAccountId =
      typeof source.activeAccountId === "string"
        ? oldToNewId.get(source.activeAccountId) ?? null
        : null;
    const database: AccountDatabase = {
      accounts,
      activeAccountId: activeAccountId && accounts.some((entry) => entry.id === activeAccountId)
        ? activeAccountId
        : accounts[0]?.id ?? null
    };

    // Always rewrite the database using the LocalAccount-only schema. This
    // removes any legacy encrypted Microsoft credentials from disk.
    await saveDatabase(database);
    await writeJson<null>(paths.accountFile, null);
    return database;
  }

  // Migrate the original single-profile account.json format.
  const legacy = await readJson<Record<string, unknown> | null>(paths.accountFile, null);
  const accounts: LocalAccount[] = [];
  if (legacy && typeof legacy.name === "string") {
    try {
      accounts.push(buildLocalAccount(legacy.name, legacy.createdAt));
    } catch {
      // Ignore an invalid legacy profile.
    }
  }

  const database: AccountDatabase = {
    accounts,
    activeAccountId: accounts[0]?.id ?? null
  };
  await saveDatabase(database);
  await writeJson<null>(paths.accountFile, null);
  return database;
}

async function loadDatabase(): Promise<AccountDatabase> {
  if (cachedDatabase) return cachedDatabase;
  if (databaseLoadPromise) return databaseLoadPromise;

  databaseLoadPromise = readDatabaseFromDisk();
  try {
    const database = await databaseLoadPromise;
    cachedDatabase = database;
    return database;
  } finally {
    databaseLoadPromise = null;
  }
}

export async function getAccounts(): Promise<LocalAccount[]> {
  const database = await loadDatabase();
  return database.accounts;
}

export async function getActiveAccount(): Promise<LocalAccount | null> {
  const database = await loadDatabase();
  return database.accounts.find((account) => account.id === database.activeAccountId) ?? null;
}

export async function createLocalAccount(value: string): Promise<LocalAccount> {
  const account = buildLocalAccount(value);
  const database = await loadDatabase();
  if (database.accounts.some((entry) => entry.id === account.id)) {
    throw new Error("A Local Account with this player name already exists on this device.");
  }
  database.accounts.push(account);
  database.activeAccountId = account.id;
  await saveDatabase(database);
  return account;
}

export async function activateAccount(id: string): Promise<LocalAccount> {
  const database = await loadDatabase();
  const account = database.accounts.find((entry) => entry.id === String(id));
  if (!account) throw new Error("Local Account not found on this device.");
  database.activeAccountId = account.id;
  await saveDatabase(database);
  return account;
}

export async function removeAccount(id: string): Promise<LocalAccount[]> {
  const database = await loadDatabase();
  const accountId = String(id);
  if (!database.accounts.some((entry) => entry.id === accountId)) {
    throw new Error("Local Account not found on this device.");
  }
  database.accounts = database.accounts.filter((entry) => entry.id !== accountId);
  if (database.activeAccountId === accountId) {
    database.activeAccountId = database.accounts[0]?.id ?? null;
  }
  await saveDatabase(database);
  return database.accounts;
}

export async function renameLocalAccount(
  accountId: string,
  value: string
): Promise<RenameLocalAccountResult> {
  const database = await loadDatabase();
  const saved = database.accounts.find((entry) => entry.id === String(accountId));
  if (!saved) throw new Error("Select a Local Account before changing its name.");

  const account = buildLocalAccount(value, saved.createdAt);
  if (account.id === saved.id) {
    return { account: saved, scannedWorlds: 0, migratedFiles: 0, skippedExistingFiles: 0 };
  }
  if (database.accounts.some((entry) => entry.id === account.id)) {
    throw new Error("Another Local Account already uses this player name.");
  }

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
          const previousIds = [saved.id, formatUuidForWorldFile(saved.id)];
          const nextIds = [formatUuidForWorldFile(account.id), account.id];
          const source = files.find((entry) =>
            entry.isFile() && previousIds.some((id) => entry.name === id + extension)
          );
          if (!source) continue;

          if (files.some((entry) =>
            entry.isFile() && nextIds.some((id) => entry.name === id + extension)
          )) {
            skippedExistingFiles += 1;
            continue;
          }

          const targetPath = join(directory, formatUuidForWorldFile(account.id) + extension);
          try {
            await copyFile(join(directory, source.name), targetPath, constants.COPYFILE_EXCL);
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

    database.accounts = database.accounts.map((entry) => entry.id === saved.id ? account : entry);
    if (database.activeAccountId === saved.id) database.activeAccountId = account.id;
    await saveDatabase(database);
    return { account, scannedWorlds, migratedFiles, skippedExistingFiles };
  } catch (error) {
    await Promise.all(copiedDestinations.map((path) => rm(path, { force: true }).catch(() => undefined)));
    throw error;
  }
}

export async function getActiveAccountForLaunch(): Promise<LaunchAccount | null> {
  const account = await getActiveAccount();
  return account ? { id: account.id, name: account.name, type: "local" } : null;
}

export async function signOut(): Promise<void> {
  const account = await getActiveAccount();
  if (account) await removeAccount(account.id);
}
