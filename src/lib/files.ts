import { mkdir, readFile, writeFile, unlink } from "fs/promises";
import path from "path";
import { get, put, del } from "@vercel/blob";

const localRoot = path.join(process.cwd(), ".data", "files");

function blobConfigured() {
  return Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

export async function storePrivateFile(blobPath: string, bytes: Buffer, contentType: string) {
  if (blobConfigured()) {
    await put(blobPath, bytes, { access: "private", contentType, addRandomSuffix: false });
    return;
  }
  const target = path.join(localRoot, blobPath);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
}

export async function readPrivateFile(blobPath: string): Promise<Buffer | null> {
  if (blobConfigured()) {
    const result = await get(blobPath, { access: "private", useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    const chunks: Buffer[] = [];
    const reader = result.stream.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks);
  }
  try {
    return await readFile(path.join(localRoot, blobPath));
  } catch {
    return null;
  }
}

export async function deletePrivateFile(blobPath: string) {
  if (blobConfigured()) {
    await del(blobPath);
    return;
  }
  try {
    await unlink(path.join(localRoot, blobPath));
  } catch {
    // Missing files are already cleaned up.
  }
}

export function detectFile(bytes: Buffer): { contentType: string; extension: string } | null {
  if (bytes.length >= 4 && bytes.subarray(0, 4).toString() === "%PDF") {
    return { contentType: "application/pdf", extension: "pdf" };
  }
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { contentType: "image/png", extension: "png" };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { contentType: "image/jpeg", extension: "jpg" };
  }
  return null;
}
