import { safeStorage } from "electron";
import { createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, readdir, rm } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import type {
  GameAccount, LaunchAccount, LocalAccount, MicrosoftAccount,
  MicrosoftLoginStart, RenameLocalAccountResult
} from "../shared/types";
import { getInstances, getPaths, readJson, writeJson } from "./store";

const LOCAL_NAME_PATTERN = /^[A-Za-z0-9_]{3,16}$/;
const MICROSOFT_CLIENT_ID = String(process.env.MICROSOFT_CLIENT_ID || "").trim();
const AUTHORITY = "https://login.microsoftonline.com/consumers";
const OAUTH_SCOPE = "XboxLive.signin offline_access";
type StoredAccount = LocalAccount | (MicrosoftAccount & { encryptedRefreshToken: string });
interface AccountDatabase { accounts: StoredAccount[]; activeAccountId: string | null; }
interface DeviceSession {
  deviceCode: string; clientId: string; expiresAt: number; interval: number;
}
interface OAuthToken {
  access_token: string; refresh_token?: string; expires_in?: number;
  error?: string; error_description?: string; interval?: number;
}
interface XboxTokenResponse {
  Token: string;
  DisplayClaims?: { xui?: Array<{ uhs?: string }> };
}
interface MinecraftLoginResponse { access_token: string; }
interface MinecraftProfile { id: string; name: string; }

const deviceSessions = new Map<string, DeviceSession>();

function formatUuidForWorldFile(value: string): string {
  return value.replace(/^(\w{8})(\w{4})(\w{4})(\w{4})(\w{12})$/, "$1-$2-$3-$4-$5");
}

function validateLocalName(value: string): string {
  const name = String(value ?? "").trim();
  if (!LOCAL_NAME_PATTERN.test(name)) {
    throw new Error("Minecraft names must be 3–16 characters and use only letters, numbers, or underscores.");
  }
  return name;
}

/** Java's UUID.nameUUIDFromBytes(("OfflinePlayer:" + name).getBytes(UTF_8)). */
export function createOfflineUuid(name: string): string {
  const digest = createHash("md5").update(`OfflinePlayer:${name}`, "utf8").digest();
  digest[6] = (digest[6] & 0x0f) | 0x30;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  return digest.toString("hex");
}

function toPublicAccount(account: StoredAccount): GameAccount {
  if (account.type === "local") return { id: account.id, name: account.name, type: "local", createdAt: account.createdAt };
  return { id: account.id, name: account.name, type: "microsoft", createdAt: account.createdAt };
}

async function loadDatabase(): Promise<AccountDatabase> {
  const path = getPaths().accountsFile;
  const saved = await readJson<Partial<AccountDatabase> | null>(path, null);
  if (saved && Array.isArray(saved.accounts)) {
    const accounts = saved.accounts.filter((item): item is StoredAccount =>
      Boolean(item && typeof item.id === "string" && typeof item.name === "string" &&
        (item.type === "local" || (item.type === "microsoft" && typeof (item as StoredAccount & { encryptedRefreshToken?: string }).encryptedRefreshToken === "string")))
    );
    const active = accounts.some((item) => item.id === saved.activeAccountId)
      ? String(saved.activeAccountId) : accounts[0]?.id ?? null;
    const db = { accounts, activeAccountId: active };
    if (active !== saved.activeAccountId || accounts.length !== saved.accounts.length) await writeJson(path, db);
    return db;
  }

  // One-time migration from the old single-account account.json format.
  const legacy = await readJson<Record<string, unknown> | null>(getPaths().accountFile, null);
  const accounts: StoredAccount[] = [];
  if (legacy && typeof legacy.name === "string") {
    try {
      const name = validateLocalName(legacy.name);
      accounts.push({
        id: createOfflineUuid(name), name, type: "local",
        createdAt: typeof legacy.createdAt === "string" ? legacy.createdAt : new Date().toISOString()
      });
    } catch { /* Ignore an invalid legacy profile. */ }
  }
  const db = { accounts, activeAccountId: accounts[0]?.id ?? null };
  await writeJson(path, db);
  return db;
}

async function saveDatabase(db: AccountDatabase): Promise<void> {
  await writeJson(getPaths().accountsFile, db);
}

async function requestJson<T>(url: string, init: RequestInit, stage: string): Promise<T> {
  const response = await fetch(url, { ...init, signal: init.signal ?? AbortSignal.timeout(25000) });
  const raw = await response.text();
  let payload: Record<string, unknown> = {};
  try { payload = raw ? JSON.parse(raw) as Record<string, unknown> : {}; } catch { /* Preserve HTTP status below. */ }
  if (!response.ok) {
    const detail = String(payload.error_description || payload.error || payload.message || raw || "").replace(/\s+/g, " ").slice(0, 360);
    throw new Error(`${stage} failed (HTTP ${response.status})${detail ? `: ${detail}` : "."}`);
  }
  return payload as T;
}

function formBody(values: Record<string, string>): URLSearchParams {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) body.set(key, value);
  return body;
}

async function exchangeForMinecraft(microsoftAccessToken: string): Promise<{ profile: MinecraftProfile; accessToken: string }> {
  const xbox = await requestJson<XboxTokenResponse>("https://user.auth.xboxlive.com/user/authenticate", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({
      Properties: { AuthMethod: "RPS", SiteName: "user.auth.xboxlive.com", RpsTicket: `d=${microsoftAccessToken}` },
      RelyingParty: "http://auth.xboxlive.com", TokenType: "JWT"
    })
  }, "Xbox Live authentication");

  const userHash = xbox.DisplayClaims?.xui?.[0]?.uhs;
  if (!xbox.Token || !userHash) throw new Error("Xbox Live did not return a valid user token.");

  const xsts = await requestJson<XboxTokenResponse>("https://xsts.auth.xboxlive.com/xsts/authorize", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({
      Properties: { SandboxId: "RETAIL", UserTokens: [xbox.Token] },
      RelyingParty: "rp://api.minecraftservices.com/", TokenType: "JWT"
    })
  }, "Xbox XSTS authorization");

  const xstsHash = xsts.DisplayClaims?.xui?.[0]?.uhs || userHash;
  if (!xsts.Token) throw new Error("Xbox XSTS did not return a valid security token.");

  const minecraft = await requestJson<MinecraftLoginResponse>("https://api.minecraftservices.com/authentication/login_with_xbox", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({ identityToken: `XBL3.0 x=${xstsHash};${xsts.Token}` })
  }, "Minecraft Services login");

  if (!minecraft.access_token) throw new Error("Minecraft Services did not return a game access token.");

  const profile = await requestJson<MinecraftProfile>("https://api.minecraftservices.com/minecraft/profile", {
    headers: { Authorization: `Bearer ${minecraft.access_token}`, Accept: "application/json" }
  }, "Minecraft Java profile verification");

  if (!/^[a-f0-9]{32}$/i.test(profile.id) || !profile.name) {
    throw new Error("This Microsoft account does not have an active Minecraft Java Edition profile.");
  }
  return { profile, accessToken: minecraft.access_token };
}

export async function getAccounts(): Promise<GameAccount[]> {
  const db = await loadDatabase();
  return db.accounts.map(toPublicAccount);
}

export async function getActiveAccount(): Promise<GameAccount | null> {
  const db = await loadDatabase();
  const active = db.accounts.find((item) => item.id === db.activeAccountId);
  return active ? toPublicAccount(active) : null;
}

export async function activateAccount(id: string): Promise<GameAccount | null> {
  const db = await loadDatabase();
  const account = db.accounts.find((item) => item.id === id);
  if (!account) throw new Error("Account not found on this device.");
  db.activeAccountId = account.id;
  await saveDatabase(db);
  return toPublicAccount(account);
}

export async function removeAccount(id: string): Promise<GameAccount[]> {
  const db = await loadDatabase();
  if (!db.accounts.some((item) => item.id === id)) throw new Error("Account not found on this device.");
  db.accounts = db.accounts.filter((item) => item.id !== id);
  if (db.activeAccountId === id) db.activeAccountId = db.accounts[0]?.id ?? null;
  await saveDatabase(db);
  return db.accounts.map(toPublicAccount);
}

export async function createLocalAccount(value: string): Promise<LocalAccount> {
  const name = validateLocalName(value);
  const account: LocalAccount = {
    id: createOfflineUuid(name), name, type: "local", createdAt: new Date().toISOString()
  };
  const db = await loadDatabase();
  if (db.accounts.some((item) => item.id === account.id)) {
    throw new Error("A Local Account with this player name already exists on this device.");
  }
  db.accounts.push(account);
  db.activeAccountId = account.id;
  await saveDatabase(db);
  return account;
}

export async function renameLocalAccount(value: string): Promise<RenameLocalAccountResult> {
  const db = await loadDatabase();
  const saved = db.accounts.find((item) => item.id === db.activeAccountId);
  if (!saved || saved.type !== "local") throw new Error("Select a Local Account before changing its name.");
  const name = validateLocalName(value);
  const nextId = createOfflineUuid(name);
  if (nextId === saved.id) return { account: saved, scannedWorlds: 0, migratedFiles: 0, skippedExistingFiles: 0 };
  if (db.accounts.some((item) => item.id === nextId)) throw new Error("Another Local Account already uses this player name.");

  const account: LocalAccount = { id: nextId, name, type: "local", createdAt: saved.createdAt };
  const instances = await getInstances();
  const instanceRoot = resolve(getPaths().instances);
  const dataDirectories = ["playerdata", "stats", "advancements"] as const;
  const copiedDestinations: string[] = [];
  let scannedWorlds = 0, migratedFiles = 0, skippedExistingFiles = 0;

  try {
    for (const instance of instances) {
      const gameDirectory = resolve(instance.gameDirectory);
      const relativeGamePath = relative(instanceRoot, gameDirectory);
      if (!relativeGamePath || relativeGamePath.startsWith("..") || relativeGamePath.split(sep).includes("..")) continue;
      let worlds;
      try { worlds = await readdir(join(gameDirectory, "saves"), { withFileTypes: true }); } catch { continue; }
      for (const world of worlds) {
        if (!world.isDirectory()) continue;
        scannedWorlds += 1;
        for (const folderName of dataDirectories) {
          const directory = join(gameDirectory, "saves", world.name, folderName);
          let files;
          try { files = await readdir(directory, { withFileTypes: true }); } catch { continue; }
          const extension = folderName === "playerdata" ? ".dat" : ".json";
          const oldIds = [saved.id, formatUuidForWorldFile(saved.id)];
          const newIds = [formatUuidForWorldFile(nextId), nextId];
          const source = files.find((entry) => entry.isFile() && oldIds.some((id) => entry.name === `${id}${extension}`));
          if (!source) continue;
          if (files.some((entry) => entry.isFile() && newIds.some((id) => entry.name === `${id}${extension}`))) {
            skippedExistingFiles += 1; continue;
          }
          const targetPath = join(directory, `${formatUuidForWorldFile(nextId)}${extension}`);
          try {
            await copyFile(join(directory, source.name), targetPath, constants.COPYFILE_EXCL);
            copiedDestinations.push(targetPath); migratedFiles += 1;
          } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "EEXIST") { skippedExistingFiles += 1; continue; }
            throw error;
          }
        }
      }
    }
    const index = db.accounts.findIndex((item) => item.id === saved.id);
    db.accounts[index] = account;
    db.activeAccountId = nextId;
    await saveDatabase(db);
    return { account, scannedWorlds, migratedFiles, skippedExistingFiles };
  } catch (error) {
    await Promise.all(copiedDestinations.map((path) => rm(path, { force: true }).catch(() => undefined)));
    throw error;
  }
}

export async function startMicrosoftLogin(): Promise<MicrosoftLoginStart> {
  if (!MICROSOFT_CLIENT_ID) {
    throw new Error("Microsoft sign-in is not configured in this build. Set MICROSOFT_CLIENT_ID in the build environment and rebuild ZentrixPad.");
  }
  const result = await requestJson<{
    device_code: string; user_code: string; verification_uri: string;
    message: string; expires_in: number; interval?: number;
  }>(`${AUTHORITY}/oauth2/v2.0/devicecode`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: formBody({ client_id: MICROSOFT_CLIENT_ID, scope: OAUTH_SCOPE })
  }, "Microsoft device-code request");

  if (!result.device_code || !result.user_code || !result.verification_uri) {
    throw new Error("Microsoft returned an incomplete device sign-in response.");
  }
  const sessionId = randomUUID();
  const interval = Math.max(5, Number(result.interval) || 5);
  deviceSessions.set(sessionId, {
    deviceCode: result.device_code, clientId: MICROSOFT_CLIENT_ID,
    expiresAt: Date.now() + Math.max(60, result.expires_in || 900) * 1000,
    interval
  });
  return {
    sessionId, userCode: result.user_code, verificationUri: result.verification_uri,
    message: result.message, expiresIn: result.expires_in || 900, interval
  };
}

async function persistMicrosoftAccount(token: OAuthToken): Promise<MicrosoftAccount> {
  if (!token.refresh_token) throw new Error("Microsoft did not return a refresh token. Please restart the sign-in flow.");
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error("Secure credential storage is unavailable on this device. Microsoft sign-in cannot be saved safely.");
  }
  const { profile } = await exchangeForMinecraft(token.access_token);
  const account: MicrosoftAccount = {
    id: profile.id.toLowerCase(), name: profile.name, type: "microsoft",
    createdAt: new Date().toISOString()
  };
  const encryptedRefreshToken = safeStorage.encryptString(token.refresh_token).toString("base64");
  const db = await loadDatabase();
  const previous = db.accounts.find((item) => item.id === account.id);
  const stored: StoredAccount = {
    ...account,
    createdAt: previous?.createdAt ?? account.createdAt,
    encryptedRefreshToken
  };
  db.accounts = [...db.accounts.filter((item) => item.id !== account.id), stored];
  db.activeAccountId = account.id;
  await saveDatabase(db);
  return account;
}

export async function completeMicrosoftLogin(sessionId: string): Promise<MicrosoftAccount> {
  const session = deviceSessions.get(sessionId);
  if (!session) throw new Error("This Microsoft sign-in session has expired. Start again.");
  let interval = session.interval;

  try {
    while (Date.now() < session.expiresAt) {
      await new Promise((resolve) => setTimeout(resolve, interval * 1000));
      const response = await fetch(`${AUTHORITY}/oauth2/v2.0/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: formBody({
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
          client_id: session.clientId, device_code: session.deviceCode
        }),
        signal: AbortSignal.timeout(20000)
      });
      const payload = await response.json() as OAuthToken;
      if (response.ok && payload.access_token) return await persistMicrosoftAccount(payload);
      if (payload.error === "authorization_pending") continue;
      if (payload.error === "slow_down") { interval += 5; continue; }
      if (payload.error === "authorization_declined" || payload.error === "access_denied") {
        throw new Error("Microsoft sign-in was declined.");
      }
      if (payload.error === "expired_token") throw new Error("The Microsoft sign-in code expired. Start again.");
      throw new Error(String(payload.error_description || payload.error || "Microsoft sign-in could not be completed."));
    }
    throw new Error("The Microsoft sign-in code expired. Start again.");
  } finally {
    deviceSessions.delete(sessionId);
  }
}

async function refreshMicrosoftAccessToken(account: StoredAccount & { type: "microsoft"; encryptedRefreshToken: string }): Promise<{
  account: MicrosoftAccount; accessToken: string;
}> {
  if (!safeStorage.isEncryptionAvailable()) throw new Error("Secure credential storage is unavailable. Sign in to Microsoft again.");
  let refreshToken: string;
  try { refreshToken = safeStorage.decryptString(Buffer.from(account.encryptedRefreshToken, "base64")); }
  catch { throw new Error("The saved Microsoft credential could not be decrypted. Remove this account and sign in again."); }

  const token = await requestJson<OAuthToken>(`${AUTHORITY}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: formBody({
      client_id: MICROSOFT_CLIENT_ID,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      scope: OAUTH_SCOPE
    })
  }, "Microsoft token refresh");

  if (!token.access_token) throw new Error("Microsoft did not return a refreshed access token. Sign in again.");
  const minecraft = await exchangeForMinecraft(token.access_token);
  const profile = minecraft.profile;
  const refreshed: MicrosoftAccount = {
    id: profile.id.toLowerCase(), name: profile.name, type: "microsoft",
    createdAt: account.createdAt
  };
  const newRefreshToken = token.refresh_token || refreshToken;
  const db = await loadDatabase();
  db.accounts = db.accounts.filter((item) => item.id !== account.id);
  db.accounts.push({
    ...refreshed,
    encryptedRefreshToken: safeStorage.encryptString(newRefreshToken).toString("base64")
  });
  db.activeAccountId = refreshed.id;
  await saveDatabase(db);
  return { account: refreshed, accessToken: minecraft.accessToken };
}

export async function getActiveAccountForLaunch(): Promise<LaunchAccount | null> {
  const db = await loadDatabase();
  const active = db.accounts.find((item) => item.id === db.activeAccountId);
  if (!active) return null;
  if (active.type === "local") return { id: active.id, name: active.name, type: "local" };
  const refreshed = await refreshMicrosoftAccessToken(active);
  return {
    id: refreshed.account.id, name: refreshed.account.name,
    type: "microsoft", accessToken: refreshed.accessToken
  };
}

export async function signOut(): Promise<void> {
  const db = await loadDatabase();
  if (!db.activeAccountId) return;
  await removeAccount(db.activeAccountId);
}
