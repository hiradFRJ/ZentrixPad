import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { InstanceConfig, ModLoaderType } from "../shared/types";
import { createInstance, deleteInstance } from "./minecraft";
import { installModLoader } from "./loaders";
import { getInstances } from "./store";

interface MrpackFile {
  path: string;
  hashes: { sha1?: string; sha512?: string };
  downloads: string[];
  fileSize?: number;
  env?: { client?: "required" | "optional" | "unsupported"; server?: string };
}
interface MrpackIndex {
  formatVersion: number;
  game: string;
  name: string;
  versionId?: string;
  summary?: string;
  files: MrpackFile[];
  dependencies: Record<string, string>;
}
interface ZipEntry {
  name: string;
  flags: number;
  method: number;
  crc: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
  externalAttributes: number;
}

const MAX_ARCHIVE_BYTES = 512 * 1024 * 1024;
const MAX_ENTRY_BYTES = 300 * 1024 * 1024;
const MAX_UNCOMPRESSED_BYTES = 1024 * 1024 * 1024;
const MAX_ENTRIES = 20000;
const ALLOWED_DOWNLOAD_HOSTS = new Set([
  "cdn.modrinth.com", "github.com", "raw.githubusercontent.com",
  "gitlab.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com"
]);

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function safePackPath(input: string): string {
  const value = String(input || "");
  if (!value || value.includes("\\") || value.includes("\0") || value.startsWith("/") || /^[A-Za-z]:/.test(value)) {
    throw new Error("The modpack contains an unsafe file path.");
  }
  const parts = value.split("/");
  if (parts.some((part) => part === ".." || part === "." || part === "")) {
    throw new Error("The modpack contains a path-traversal entry.");
  }
  return parts.join("/");
}

function parseZipDirectory(buffer: Buffer): ZipEntry[] {
  if (buffer.length < 22 || buffer.length > MAX_ARCHIVE_BYTES) throw new Error("The selected modpack archive has an invalid size.");
  const searchStart = Math.max(0, buffer.length - 65557);
  let eocd = -1;
  for (let i = buffer.length - 22; i >= searchStart; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("This file is not a supported ZIP-based Modrinth modpack.");
  const disk = buffer.readUInt16LE(eocd + 4);
  const centralDisk = buffer.readUInt16LE(eocd + 6);
  const entriesOnDisk = buffer.readUInt16LE(eocd + 8);
  const totalEntries = buffer.readUInt16LE(eocd + 10);
  const centralSize = buffer.readUInt32LE(eocd + 12);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  if (disk !== 0 || centralDisk !== 0 || entriesOnDisk !== totalEntries ||
      totalEntries > MAX_ENTRIES || centralOffset + centralSize > eocd ||
      totalEntries === 0xffff || centralOffset === 0xffffffff || centralSize === 0xffffffff) {
    throw new Error("The modpack uses an unsupported or malformed ZIP directory.");
  }

  const entries: ZipEntry[] = [];
  let cursor = centralOffset;
  let totalUncompressed = 0;
  const seen = new Set<string>();
  for (let index = 0; index < totalEntries; index += 1) {
    if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error("The modpack ZIP directory is corrupt.");
    }
    const flags = buffer.readUInt16LE(cursor + 8);
    const method = buffer.readUInt16LE(cursor + 10);
    const crc = buffer.readUInt32LE(cursor + 16);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const externalAttributes = buffer.readUInt32LE(cursor + 38);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const end = cursor + 46 + nameLength + extraLength + commentLength;
    if (end > buffer.length || (flags & 1) !== 0 || (method !== 0 && method !== 8) ||
        compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localOffset === 0xffffffff) {
      throw new Error("The modpack contains an encrypted, malformed, or unsupported ZIP entry.");
    }
    const rawName = buffer.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8");
    const isDirectory = rawName.endsWith("/");
    const name = isDirectory ? rawName.slice(0, -1) : safePackPath(rawName);
    const unixMode = externalAttributes >>> 16;
    if (((unixMode & 0xf000) === 0xa000)) throw new Error("Symbolic links are not allowed in modpacks.");
    if (!isDirectory) {
      if (seen.has(name)) throw new Error("The modpack contains duplicate file paths.");
      seen.add(name);
      if (uncompressedSize > MAX_ENTRY_BYTES) throw new Error("A modpack file is larger than the allowed 300 MB limit.");
      totalUncompressed += uncompressedSize;
      if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) throw new Error("The modpack expands beyond the 1 GB safety limit.");
      entries.push({ name, flags, method, crc, compressedSize, uncompressedSize, localOffset, externalAttributes });
    }
    cursor = end;
  }
  return entries;
}

function extractZipEntry(buffer: Buffer, entry: ZipEntry): Buffer {
  const offset = entry.localOffset;
  if (offset + 30 > buffer.length || buffer.readUInt32LE(offset) !== 0x04034b50) {
    throw new Error(`The modpack entry "${entry.name}" has a broken local ZIP header.`);
  }
  const localNameLength = buffer.readUInt16LE(offset + 26);
  const localExtraLength = buffer.readUInt16LE(offset + 28);
  const dataStart = offset + 30 + localNameLength + localExtraLength;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > buffer.length) throw new Error(`The modpack entry "${entry.name}" is truncated.`);
  const compressed = buffer.subarray(dataStart, dataEnd);
  let result: Buffer;
  try {
    result = entry.method === 0
      ? Buffer.from(compressed)
      : inflateRawSync(compressed, { maxOutputLength: MAX_ENTRY_BYTES });
  } catch {
    throw new Error(`Could not decompress modpack file "${entry.name}".`);
  }
  if (result.length !== entry.uncompressedSize || crc32(result) !== entry.crc) {
    throw new Error(`The modpack file "${entry.name}" failed its ZIP integrity check.`);
  }
  return result;
}

function resolveInside(root: string, packPath: string): string {
  const safe = safePackPath(packPath);
  const target = resolve(root, ...safe.split("/"));
  const relativePath = relative(resolve(root), target);
  if (!relativePath || relativePath.startsWith("..") || isAbsolute(relativePath) || relativePath.split(sep).includes("..")) {
    throw new Error("Refusing to write a modpack file outside the game directory.");
  }
  return target;
}

function hash(data: Buffer, algorithm: "sha1" | "sha512"): string {
  return createHash(algorithm).update(data).digest("hex");
}

async function downloadPackFile(file: MrpackFile, gameDirectory: string): Promise<void> {
  const target = resolveInside(gameDirectory, file.path);
  const expectedSha1 = String(file.hashes?.sha1 || "").toLowerCase();
  const expectedSha512 = String(file.hashes?.sha512 || "").toLowerCase();
  if (!/^[a-f0-9]{40}$/.test(expectedSha1) || !/^[a-f0-9]{128}$/.test(expectedSha512)) {
    throw new Error(`Modrinth manifest is missing valid SHA-1/SHA-512 checksums for "${file.path}".`);
  }
  if (!Array.isArray(file.downloads) || file.downloads.length === 0) {
    throw new Error(`No download URL was provided for modpack file "${file.path}".`);
  }

  let bytes: Buffer | null = null;
  let lastError: unknown = null;
  for (const candidate of file.downloads.slice(0, 5)) {
    try {
      const url = new URL(candidate);
      if (url.protocol !== "https:" || !ALLOWED_DOWNLOAD_HOSTS.has(url.hostname.toLowerCase()) ||
          url.username || url.password) throw new Error("Modrinth supplied a download URL outside the trusted HTTPS host list.");
      const response = await fetch(url, {
        signal: AbortSignal.timeout(120000),
        headers: { "User-Agent": "ZentrixPad/1.2.0 (github.com/hiradFRJ/ZentrixPad)" }
      });
      if (!response.ok) throw new Error(`Modpack file download failed (HTTP ${response.status}).`);
      const finalUrl = new URL(response.url);
      if (finalUrl.protocol !== "https:" || !ALLOWED_DOWNLOAD_HOSTS.has(finalUrl.hostname.toLowerCase())) {
        throw new Error("The modpack download redirected to an untrusted host.");
      }
      const declared = Number(response.headers.get("content-length") || file.fileSize || 0);
      if (declared > MAX_ENTRY_BYTES) throw new Error("A modpack file exceeds the 300 MB download limit.");
      const arrayBuffer = await response.arrayBuffer();
      if (arrayBuffer.byteLength > MAX_ENTRY_BYTES) throw new Error("A modpack file exceeds the 300 MB download limit.");
      bytes = Buffer.from(arrayBuffer);
      break;
    } catch (error) {
      lastError = error;
    }
  }
  if (!bytes) throw lastError instanceof Error ? lastError : new Error("A modpack file could not be downloaded.");
  if (typeof file.fileSize === "number" && file.fileSize !== bytes.length) {
    throw new Error(`The downloaded size does not match the manifest for "${file.path}".`);
  }
  if (hash(bytes, "sha1") !== expectedSha1 || hash(bytes, "sha512") !== expectedSha512) {
    throw new Error(`SHA-1/SHA-512 verification failed for modpack file "${file.path}".`);
  }
  await mkdir(dirname(target), { recursive: true });
  const temporary = `${target}.zentrix-${Date.now()}.part`;
  await writeFile(temporary, bytes, { flag: "wx" });
  await rename(temporary, target);
}

async function copyOverrides(entries: ZipEntry[], archive: Buffer, gameDirectory: string): Promise<void> {
  // The format defines client-overrides as an overlay applied after overrides.
  for (const prefix of ["overrides/", "client-overrides/"]) {
    for (const entry of entries) {
      if (!entry.name.startsWith(prefix)) continue;
      const relativePath = entry.name.slice(prefix.length);
      if (!relativePath) continue;
      const target = resolveInside(gameDirectory, relativePath);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, extractZipEntry(archive, entry));
    }
  }
}

function getLoader(dependencies: Record<string, string>): { loader: ModLoaderType; version: string } | null {
  const mappings: Array<[string, ModLoaderType]> = [
    ["fabric-loader", "fabric"], ["quilt-loader", "quilt"],
    ["forge", "forge"], ["neoforge", "neoforge"]
  ];
  const found = mappings.filter(([key]) => Boolean(dependencies[key]));
  if (found.length > 1) throw new Error("The modpack declares more than one mod loader. Import was stopped to avoid a mixed installation.");
  if (!found.length) return null;
  const [key, loader] = found[0];
  return { loader, version: String(dependencies[key]) };
}

export async function importModrinthModpack(filePath: string): Promise<InstanceConfig> {
  const archive = await readFile(filePath);
  const entries = parseZipDirectory(archive);
  const manifestEntry = entries.find((entry) => entry.name === "modrinth.index.json");
  if (!manifestEntry || manifestEntry.uncompressedSize > 4 * 1024 * 1024) {
    throw new Error("This archive does not contain a valid root modrinth.index.json file.");
  }
  let manifest: MrpackIndex;
  try { manifest = JSON.parse(extractZipEntry(archive, manifestEntry).toString("utf8")) as MrpackIndex; }
  catch { throw new Error("The Modrinth modpack manifest is not valid JSON."); }

  if (manifest.formatVersion !== 1 || manifest.game !== "minecraft" ||
      typeof manifest.name !== "string" || !manifest.name.trim() ||
      typeof manifest.dependencies?.minecraft !== "string" ||
      !Array.isArray(manifest.files)) {
    throw new Error("This Modrinth modpack uses an unsupported format or has an incomplete manifest.");
  }
  if (manifest.files.length > MAX_ENTRIES) throw new Error("This modpack contains too many external files.");
  let declaredDownloadBytes = 0;
  const manifestPaths = new Set<string>();
  for (const file of manifest.files) {
    const safePath = safePackPath(file.path);
    if (manifestPaths.has(safePath)) throw new Error("The modpack manifest contains duplicate target paths.");
    manifestPaths.add(safePath);
    if (file.env?.client === "unsupported" || file.env?.client === "optional") continue;
    if (!Number.isSafeInteger(file.fileSize) || Number(file.fileSize) < 0 || Number(file.fileSize) > MAX_ENTRY_BYTES) {
      throw new Error(`The modpack has an invalid or oversized file declaration for "${safePath}".`);
    }
    declaredDownloadBytes += Number(file.fileSize);
    if (declaredDownloadBytes > MAX_UNCOMPRESSED_BYTES) {
      throw new Error("The modpack downloads exceed the 1 GB safety limit.");
    }
  }

  const loader = getLoader(manifest.dependencies);
  const instance = await createInstance({
    name: manifest.name.trim().slice(0, 32),
    version: manifest.dependencies.minecraft
  });

  try {
    if (loader) await installModLoader(instance.id, loader.loader, loader.version);
    for (const file of manifest.files) {
      if (file.env?.client === "unsupported" || file.env?.client === "optional") continue;
      await downloadPackFile(file, instance.gameDirectory);
    }
    await copyOverrides(entries, archive, instance.gameDirectory);
    const created = (await getInstances()).find((item) => item.id === instance.id);
    if (!created) throw new Error("The imported modpack instance disappeared.");
    return created;
  } catch (error) {
    await deleteInstance(instance.id).catch(() => undefined);
    throw error;
  }
}
