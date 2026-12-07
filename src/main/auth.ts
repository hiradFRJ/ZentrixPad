import { safeStorage, shell } from "electron";
import { PublicClientApplication } from "@azure/msal-node";
import { MicrosoftAuthenticator } from "@xmcl/user";
import type { AuthProgress, PublicAccount } from "../shared/types";
import { getPaths, readJson, writeJson } from "./store";

interface StoredAccount extends PublicAccount {
  encryptedAccessToken: string;
}

const CLIENT_ID = process.env.MICROSOFT_CLIENT_ID?.trim() || "";

export function isMicrosoftAuthConfigured(): boolean {
  return CLIENT_ID.length > 0;
}

export async function getPublicAccount(): Promise<PublicAccount | null> {
  const account = await readJson<StoredAccount | null>(getPaths().accountFile, null);
  if (!account) return null;
  return {
    id: account.id,
    name: account.name,
    expiresAt: account.expiresAt
  };
}

export async function getMinecraftAccessToken(): Promise<string> {
  const account = await readJson<StoredAccount | null>(getPaths().accountFile, null);
  if (!account) {
    throw new Error("Connect a Microsoft account before launching Minecraft.");
  }
  if (account.expiresAt <= Date.now() + 60_000) {
    throw new Error("Your Minecraft session has expired. Sign in again to continue.");
  }
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error("Secure credential storage is unavailable on this device.");
  }
  return safeStorage.decryptString(
    Buffer.from(account.encryptedAccessToken, "base64")
  );
}

export async function signIn(
  onProgress: (progress: AuthProgress) => void
): Promise<PublicAccount> {
  if (!CLIENT_ID) {
    throw new Error(
      "Microsoft sign-in is not configured. Add MICROSOFT_CLIENT_ID to .env.local or the GitHub Actions secret."
    );
  }
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error("Secure credential storage is unavailable on this device.");
  }

  const client = new PublicClientApplication({
    auth: {
      clientId: CLIENT_ID,
      authority: "https://login.microsoftonline.com/consumers"
    }
  });

  const microsoftResult = await client.acquireTokenByDeviceCode({
    scopes: ["XboxLive.signin", "offline_access"],
    deviceCodeCallback: async (response) => {
      onProgress({
        message: response.message,
        userCode: response.userCode,
        verificationUri: response.verificationUri
      });
      if (response.verificationUri) {
        void shell.openExternal(response.verificationUri).catch(() => undefined);
      }
    }
  });

  if (!microsoftResult?.accessToken) {
    throw new Error("Microsoft did not return an access token.");
  }

  onProgress({ message: "Verifying Xbox and Minecraft account…" });

  const authenticator = new MicrosoftAuthenticator();
  const xbox = await authenticator.acquireXBoxToken(microsoftResult.accessToken);
  const minecraftXsts = xbox.minecraftXstsResponse;
  const uhs = minecraftXsts.DisplayClaims.xui[0]?.uhs;

  if (!uhs || !minecraftXsts.Token) {
    throw new Error("Microsoft sign-in completed, but Xbox authentication was incomplete.");
  }

  const minecraftAuth = await authenticator.loginMinecraftWithXBox(
    uhs,
    minecraftXsts.Token
  );

  const headers = {
    Authorization: `Bearer ${minecraftAuth.access_token}`
  };

  const entitlementsResponse = await fetch(
    "https://api.minecraftservices.com/entitlements/mcstore",
    { headers, signal: AbortSignal.timeout(15000) }
  );

  if (!entitlementsResponse.ok) {
    throw new Error(
      `Minecraft ownership could not be verified (HTTP ${entitlementsResponse.status}).`
    );
  }

  const entitlements = (await entitlementsResponse.json()) as {
    items?: Array<{ name?: string; signature?: string }>;
  };
  const ownsMinecraft = Array.isArray(entitlements.items) &&
    entitlements.items.some((item) =>
      item.name === "product_minecraft" || item.name === "game_minecraft"
    );
  if (!ownsMinecraft) {
    throw new Error("This Microsoft account does not appear to own Minecraft Java Edition.");
  }

  const profileResponse = await fetch(
    "https://api.minecraftservices.com/minecraft/profile",
    { headers, signal: AbortSignal.timeout(15000) }
  );
  if (!profileResponse.ok) {
    throw new Error(
      `Minecraft profile could not be loaded (HTTP ${profileResponse.status}).`
    );
  }

  const profile = (await profileResponse.json()) as { id?: string; name?: string };
  if (!profile.id || !profile.name) {
    throw new Error("The Minecraft profile response was incomplete.");
  }

  const account: StoredAccount = {
    id: profile.id,
    name: profile.name,
    expiresAt: Date.now() + minecraftAuth.expires_in * 1000,
    encryptedAccessToken: safeStorage
      .encryptString(minecraftAuth.access_token)
      .toString("base64")
  };

  await writeJson(getPaths().accountFile, account);
  onProgress({ message: `Signed in as ${profile.name}.` });

  return {
    id: account.id,
    name: account.name,
    expiresAt: account.expiresAt
  };
}

export async function signOut(): Promise<void> {
  await writeJson<null>(getPaths().accountFile, null);
}

export async function clearExpiredSession(): Promise<void> {
  const account = await readJson<StoredAccount | null>(getPaths().accountFile, null);
  if (account && account.expiresAt <= Date.now()) {
    await writeJson<null>(getPaths().accountFile, null);
  }
}
