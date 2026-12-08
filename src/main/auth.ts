import { constants } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { copyFile, readdir, rm } from "node:fs/promises";
import { relative, resolve, sep, join } from "node:path";
import { safeStorage } from "electron";
import type {
  AccountState,
  LaunchAccount,
  LauncherAccount,
  LocalAccount,
  MicrosoftAccount,
  MicrosoftLoginPrompt,
  RenameLocalAccountResult
} from "../shared/types";
import { getInstances, getPaths, readJson, writeJson } from "./store";

const LOCAL_NAME_PATTERN = /^[A-Za-z0-9_]{3,16}$/;
const MICROSOFT_CLIENT_ID = String(process.env.MICROSOFT_CLIENT_ID || "").trim();
const DEVICE_CODE_ENDPOINT = "https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode";
const TOKEN_ENDPOINT = "https://login.microsoftonline.com/consumers/oauth2/v2.0/token";
const OAUTH_SCOPE = "XboxLive.signin offline_access";
const pendingLogins = new Map<string, {
  deviceCode: string;
  interval: number;
  expiresAt: number;
}>();

interface StoredMicrosoftAccount extends MicrosoftAccount {
  encryptedAccessToken: string;
  encryptedRefreshToken: string;
  expiresAt: number;
}
type StoredAccount = LocalAccount | StoredMicrosoftAccount;
interface PersistedAccounts {
  accounts: StoredAccount[];
  activeAccountId: string | null;
}
interface MicrosoftTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
  error?: string;
  error_description?: string;
  interval?: number;
  expires_at?: number;
}
interface MinecraftTokenBundle {
  id: string;
  name: string;
  accessToken: string;
  expiresIn: number;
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

function isMicrosoftAccount(account: StoredAccount): account is StoredMicrosoftAccount {
  return account.type === "microsoft";
}

function publicAccount(account: StoredAccount): LauncherAccount {
  if (account.type === "local") return account;
  return { id: account.id, name: account.name, type: "microsoft", createdAt: account.createdAt };
}

async function readAccounts(): Promise<PersistedAccounts> {
  const saved = await readJson<unknown>(getPaths().accountsFile, null);
  if (saved && typeof saved === "object" && Array.isArray((saved as PersistedAccounts).accounts)) {
    const candidate = saved as PersistedAccounts;
    const accounts = candidate.accounts.filter((account): account is StoredAccount => {
      if (!account || typeof account !== "object") return false;
      if (account.type === "local") return typeof account.id === "string" && typeof account.name === "string";
      return account.type === "microsoft" &&
        typeof account.id === "string" &&
        typeof account.name === "string" &&
        typeof account.encryptedAccessToken === "string" &&
        typeof account.encryptedRefreshToken === "string";
    });
    const activeAccountId = accounts.some((account) => account.id === candidate.activeAccountId)
      ? candidate.activeAccountId
      : accounts[0]?.id ?? null;
    return { accounts, activeAccountId };
  }

  // Migrate the single-profile file used by ZentrixPad <= 1.1.x.
  const legacy = await readJson<Record<string, unknown> | null>(getPaths().accountFile, null);
  let accounts: StoredAccount[] = [];
  if (legacy && typeof legacy.name === "string") {
    try {
      const name = validateLocalName(legacy.name);
      accounts = [{
        id: createOfflineUuid(name),
        name,
        type: "local",
        createdAt: typeof legacy.createdAt === "string" ? legacy.createdAt : new Date().toISOString()
      }];
    } catch {
      accounts = [];
    }
  }
  const migrated: PersistedAccounts = {
    accounts,
    activeAccountId: accounts[0]?.id ?? null
  };
  await writeAccounts(migrated);
  return migrated;
}

async function writeAccounts(state: PersistedAccounts): Promise<void> {
  await writeJson(getPaths().accountsFile, state);
}

async function currentAccountState(): Promise<AccountState> {
  const state = await readAccounts();
  const accounts = state.accounts.map(publicAccount);
  return {
    accounts,
    activeAccountId: state.activeAccountId,
    account: accounts.find((account) => account.id === state.activeAccountId) ?? null
  };
}

export async function getAccountState(): Promise<AccountState> {
  return currentAccountState();
}

export function isMicrosoftLoginConfigured(): boolean {
  return MICROSOFT_CLIENT_ID.length > 0;
}

function requireSecureTokenStorage(): void {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error("Secure token storage is unavailable on this device. Enable Windows credential protection and restart ZentrixPad.");
  }
}

function encryptToken(token: string): string {
  requireSecureTokenStorage();
  return safeStorage.encryptString(token).toString("base64");
}

function decryptToken(value: string): string {
  requireSecureTokenStorage();
  return safeStorage.decryptString(Buffer.from(value, "base64"));
}

export async function addLocalAccount(value: string): Promise<AccountState> {
  const name = validateLocalName(value);
  const state = await readAccounts();
  const id = createOfflineUuid(name);
  if (state.accounts.some((account) => account.id === id)) {
    throw new Error("An account with this offline player name already exists.");
  }
  const account: LocalAccount = {
    id,
    name,
    type: "local",
    createdAt: new Date().toISOString()
  };
  state.accounts.push(account);
  if (!state.activeAccountId) state.activeAccountId = account.id;
  await writeAccounts(state);
  return currentAccountState();
}

function formatUuidForWorldFile(value: string): string {
  return value.replace(/^(\w{8})(\w{4})(\w{4})(\w{4})(\w{12})$/, "$1-$2-$3-$4-$5");
}

export async function renameLocalAccount(accountId: string, value: string): Promise<RenameLocalAccountResult> {
  const state = await readAccounts();
  const saved = state.accounts.find((account) => account.id === accountId);
  if (!saved || saved.type !== "local") throw new Error("Select a Local Account before changing its name.");
  const name = validateLocalName(value);
  const nextId = createOfflineUuid(name);
  if (state.accounts.some((account) => account.id === nextId && account.id !== accountId)) {
    throw new Error("Another Local Account already uses that player name.");
  }
  if (nextId === saved.id) {
    return { account: saved, scannedWorlds: 0, migratedFiles: 0, skippedExistingFiles: 0 };
  }

  const account: LocalAccount = {
    id: nextId,
    name,
    type: "local",
    createdAt: saved.createdAt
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
      if (!relativeGamePath || relativeGamePath.startsWith("..") || relativeGamePath.split(sep).includes("..")) continue;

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
          const targetPath = join(directory, `${formatUuidForWorldFile(nextId)}${extension}`);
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

    state.accounts = state.accounts.map((entry) => entry.id === accountId ? account : entry);
    if (state.activeAccountId === accountId) state.activeAccountId = nextId;
    await writeAccounts(state);
    return { account, scannedWorlds, migratedFiles, skippedExistingFiles };
  } catch (error) {
    await Promise.all(copiedDestinations.map((path) => rm(path, { force: true }).catch(() => undefined)));
    throw error;
  }
}

export async function setActiveAccount(accountId: string): Promise<AccountState> {
  const state = await readAccounts();
  if (!state.accounts.some((account) => account.id === accountId)) throw new Error("Account not found.");
  state.activeAccountId = accountId;
  await writeAccounts(state);
  return currentAccountState();
}

export async function removeAccount(accountId: string): Promise<AccountState> {
  const state = await readAccounts();
  if (!state.accounts.some((account) => account.id === accountId)) throw new Error("Account not found.");
  state.accounts = state.accounts.filter((account) => account.id !== accountId);
  if (state.activeAccountId === accountId) state.activeAccountId = state.accounts[0]?.id ?? null;
  await writeAccounts(state);
  return currentAccountState();
}

async function readJsonResponse<T>(response: Response, stage: string): Promise<T> {
  const body = await response.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = body ? JSON.parse(body) as Record<string, unknown> : {};
  } catch {
    throw new Error(`${stage} returned an invalid response.`);
  }
  if (!response.ok) {
    const detail = typeof parsed.error_description === "string"
      ? parsed.error_description
      : typeof parsed.error === "string" ? parsed.error : `HTTP ${response.status}`;
    throw new Error(`${stage}: ${detail.slice(0, 360)}`);
  }
  return parsed as T;
}

async function postJson<T>(url: string, payload: unknown, stage: string): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30000)
  });
  return readJsonResponse<T>(response, stage);
}

async function exchangeForMinecraftToken(microsoftAccessToken: string): Promise<MinecraftTokenBundle> {
  const xbox = await postJson<{
    Token: string;
    DisplayClaims?: { xui?: Array<{ uhs?: string }> };
  }>("https://user.auth.xboxlive.com/user/authenticate", {
    Properties: {
      AuthMethod: "RPS",
      SiteName: "user.auth.xboxlive.com",
      RpsTicket: `d=${microsoftAccessToken}`
    },
    RelyingParty: "http://auth.xboxlive.com",
    TokenType: "JWT"
  }, "Xbox authentication failed");

  const xboxUserHash = xbox.DisplayClaims?.xui?.[0]?.uhs;
  if (!xbox.Token || !xboxUserHash) throw new Error("Xbox authentication did not return a valid user session.");

  const xsts = await postJson<{
    Token: string;
    DisplayClaims?: { xui?: Array<{ uhs?: string }> };
  }>("https://xsts.auth.xboxlive.com/xsts/authorize", {
    Properties: { SandboxId: "RETAIL", UserTokens: [xbox.Token] },
    RelyingParty: "rp://api.minecraftservices.com/",
    TokenType: "JWT"
  }, "Xbox security authorization failed");

  const userHash = xsts.DisplayClaims?.xui?.[0]?.uhs || xboxUserHash;
  if (!xsts.Token) throw new Error("Xbox security authorization did not return a token.");

  const minecraft = await postJson<{
    access_token: string;
    expires_in: number;
  }>("https://api.minecraftservices.com/authentication/login_with_xbox", {
    identityToken: `XBL3.0 x=${userHash};${xsts.Token}`
  }, "Minecraft sign-in failed");

  if (!minecraft.access_token || !Number.isFinite(minecraft.expires_in)) {
    throw new Error("Minecraft did not return a usable access token.");
  }

  const profileResponse = await fetch("https://api.minecraftservices.com/minecraft/profile", {
    headers: { Authorization: `Bearer ${minecraft.access_token}`, Accept: "application/json" },
    signal: AbortSignal.timeout(25000)
  });
  if (profileResponse.status === 404) {
    throw new Error("This Microsoft account does not have a Minecraft: Java Edition profile or entitlement.");
  }
  const profile = await readJsonResponse<{ id: string; name: string }>(profileResponse, "Could not load the Minecraft profile");
  if (!/^[0-9a-f]{32}$/i.test(profile.id) || !profile.name) {
    throw new Error("Minecraft returned an invalid player profile.");
  }
  return {
    id: profile.id.toLowerCase(),
    name: profile.name,
    accessToken: minecraft.access_token,
    expiresIn: minecraft.expires_in
  };
}

export async function beginMicrosoftLogin(): Promise<MicrosoftLoginPrompt> {
  if (!MICROSOFT_CLIENT_ID) {
    throw new Error("Microsoft sign-in is not configured in this build. The project owner must set MICROSOFT_CLIENT_ID and rebuild.");
  }
  const response = await fetch(DEVICE_CODE_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json" },
    body: new URLSearchParams({ client_id: MICROSOFT_CLIENT_ID, scope: OAUTH_SCOPE }),
    signal: AbortSignal.timeout(20000)
  });
  const result = await readJsonResponse<{
    device_code: string;
    user_code: string;
    verification_uri: string;
    verification_url?: string;
    expires_in: number;
    interval?: number;
    message?: string;
  }>(response, "Could not start Microsoft sign-in");
  if (!result.device_code || !result.user_code || !Number.isFinite(result.expires_in)) {
    throw new Error("Microsoft returned an incomplete device sign-in request.");
  }
  const loginId = randomUUID();
  pendingLogins.set(loginId, {
    deviceCode: result.device_code,
    interval: Math.max(5, Number(result.interval) || 5),
    expiresAt: Date.now() + result.expires_in * 1000
  });
  return {
    loginId,
    userCode: result.user_code,
    verificationUri: result.verification_uri || result.verification_url || "https://microsoft.com/devicelogin",
    expiresIn: result.expires_in,
    message: result.message || "Open the Microsoft sign-in page and enter the displayed code."
  };
}

async function tokenRequest(form: URLSearchParams): Promise<MicrosoftTokenResponse> {
  const response = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json" },
    body: form,
    signal: AbortSignal.timeout(25000)
  });
  return readJsonResponse<MicrosoftTokenResponse>(response, "Microsoft token request failed");
}

export async function completeMicrosoftLogin(loginId: string): Promise<AccountState> {
  const pending = pendingLogins.get(loginId);
  if (!pending) throw new Error("This Microsoft sign-in session has expired. Start again.");
  if (!MICROSOFT_CLIENT_ID) throw new Error("Microsoft sign-in is not configured in this build.");
  requireSecureTokenStorage();

  let interval = pending.interval;
  try {
    while (Date.now() < pending.expiresAt) {
      const form = new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        client_id: MICROSOFT_CLIENT_ID,
        device_code: pending.deviceCode
      });
      const response = await fetch(TOKEN_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json" },
        body: form,
        signal: AbortSignal.timeout(25000)
      });
      const raw = await response.text();
      let payload: MicrosoftTokenResponse;
      try {
        payload = raw ? JSON.parse(raw) as MicrosoftTokenResponse : {};
      } catch {
        throw new Error("Microsoft returned an invalid sign-in response.");
      }

      if (response.ok && payload.access_token && payload.refresh_token) {
        const minecraft = await exchangeForMinecraftToken(payload.access_token);
        const previous = await readAccounts();
        const existing = previous.accounts.find((account) => account.type === "microsoft" && account.id === minecraft.id);
        const account: StoredMicrosoftAccount = {
          id: minecraft.id,
          name: minecraft.name,
          type: "microsoft",
          createdAt: existing?.createdAt ?? new Date().toISOString(),
          encryptedAccessToken: encryptToken(minecraft.accessToken),
          encryptedRefreshToken: encryptToken(payload.refresh_token),
          expiresAt: Date.now() + minecraft.expiresIn * 1000
        };
        previous.accounts = [...previous.accounts.filter((entry) => entry.id !== account.id), account];
        previous.activeAccountId = account.id;
        await writeAccounts(previous);
        pendingLogins.delete(loginId);
        return currentAccountState();
      }

      if (payload.error === "authorization_pending") {
        await new Promise((resolve) => setTimeout(resolve, interval * 1000));
        continue;
      }
      if (payload.error === "slow_down") {
        interval += 5;
        await new Promise((resolve) => setTimeout(resolve, interval * 1000));
        continue;
      }
      if (payload.error === "authorization_declined") {
        throw new Error("Microsoft sign-in was declined.");
      }
      if (payload.error === "expired_token") {
        throw new Error("The Microsoft sign-in code expired. Start again.");
      }
      throw new Error(payload.error_description || payload.error || "Microsoft sign-in could not be completed.");
    }
    throw new Error("The Microsoft sign-in code expired. Start again.");
  } finally {
    pendingLogins.delete(loginId);
  }
}

async function refreshMicrosoftAccount(account: StoredMicrosoftAccount): Promise<{ account: StoredMicrosoftAccount; accessToken: string }> {
  requireSecureTokenStorage();
  const refreshToken = decryptToken(account.encryptedRefreshToken);
  let tokens: MicrosoftTokenResponse;
  try {
    tokens = await tokenRequest(new URLSearchParams({
      client_id: MICROSOFT_CLIENT_ID,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      scope: OAUTH_SCOPE
    }));
  } catch {
    throw new Error("Your Microsoft sign-in needs to be renewed. Remove this account and sign in again.");
  }
  if (!tokens.access_token || !tokens.refresh_token) {
    throw new Error("Microsoft did not return a refreshed session. Sign in again.");
  }
  const minecraft = await exchangeForMinecraftToken(tokens.access_token);
  if (minecraft.id !== account.id) {
    throw new Error("The refreshed Microsoft account did not match the saved Minecraft profile.");
  }
  const updated: StoredMicrosoftAccount = {
    ...account,
    name: minecraft.name,
    encryptedAccessToken: encryptToken(minecraft.accessToken),
    encryptedRefreshToken: encryptToken(tokens.refresh_token),
    expiresAt: Date.now() + minecraft.expiresIn * 1000
  };
  const state = await readAccounts();
  state.accounts = state.accounts.map((entry) => entry.id === account.id ? updated : entry);
  await writeAccounts(state);
  return { account: updated, accessToken: minecraft.accessToken };
}

export async function getActiveAccountForLaunch(): Promise<LaunchAccount | null> {
  const state = await readAccounts();
  const saved = state.accounts.find((account) => account.id === state.activeAccountId);
  if (!saved) return null;
  if (saved.type === "local") {
    return { id: saved.id, name: saved.name, type: "local" };
  }
  if (!MICROSOFT_CLIENT_ID) {
    throw new Error("Microsoft sign-in is not configured in this build. Use a Local Account or configure MICROSOFT_CLIENT_ID.");
  }
  requireSecureTokenStorage();
  if (saved.expiresAt > Date.now() + 5 * 60 * 1000) {
    try {
      return {
        id: saved.id,
        name: saved.name,
        type: "microsoft",
        accessToken: decryptToken(saved.encryptedAccessToken)
      };
    } catch {
      // A token that cannot be decrypted is handled through a clean re-authentication message below.
    }
  }
  const refreshed = await refreshMicrosoftAccount(saved);
  return {
    id: refreshed.account.id,
    name: refreshed.account.name,
    type: "microsoft",
    accessToken: refreshed.accessToken
  };
}
