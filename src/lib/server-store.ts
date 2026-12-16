import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  emptyShopStore,
  mergeShopStore,
  type ShopStore,
} from "@/lib/shop-data";

const BLOB_NAME = "dbs-safety-store.json";

function localPath() {
  if (process.env.VERCEL) {
    return path.join("/tmp", BLOB_NAME);
  }
  return path.join(process.cwd(), "data", BLOB_NAME);
}

async function readBlob(): Promise<ShopStore | null> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null;
  try {
    const { list } = await import("@vercel/blob");
    const { blobs } = await list({ prefix: BLOB_NAME });
    const file = blobs.find((b) => b.pathname === BLOB_NAME);
    if (!file) return null;
    const res = await fetch(file.url);
    if (!res.ok) return null;
    return mergeShopStore(await res.json());
  } catch {
    return null;
  }
}

async function writeBlob(store: ShopStore) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return false;
  try {
    const { put } = await import("@vercel/blob");
    await put(BLOB_NAME, JSON.stringify(store, null, 2), {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
    return true;
  } catch {
    return false;
  }
}

async function readFileStore(): Promise<ShopStore | null> {
  try {
    const raw = await readFile(localPath(), "utf8");
    return mergeShopStore(JSON.parse(raw));
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    // A missing file is a new shop. A half-written file must not become an
    // empty store, or the next save would erase the month schedule.
    if (code === "ENOENT") return null;
    throw err;
  }
}

async function writeFileStore(store: ShopStore) {
  const file = localPath();
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(store, null, 2));
  await rename(tmp, file);
}

let writeTail: Promise<void> = Promise.resolve();

function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const run = writeTail.then(job, job);
  writeTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function readShopStoreUnlocked(): Promise<ShopStore> {
  const fromBlob = await readBlob();
  if (fromBlob) return fromBlob;
  const fromFile = await readFileStore();
  if (fromFile) return fromFile;
  return emptyShopStore();
}

async function writeShopStoreUnlocked(store: ShopStore): Promise<ShopStore> {
  const next = {
    ...mergeShopStore(store),
    updatedAt: new Date().toISOString(),
  };
  await writeBlob(next);
  try {
    await writeFileStore(next);
  } catch {
    /* read-only deploy without blob still returns the payload */
  }
  return next;
}

export function readShopStore(): Promise<ShopStore> {
  return exclusive(readShopStoreUnlocked);
}

export function writeShopStore(store: ShopStore): Promise<ShopStore> {
  return exclusive(() => writeShopStoreUnlocked(store));
}

/** Read and write as one turn so overlapping saves cannot drop the schedule. */
export function updateShopStore(
  mutate: (current: ShopStore) => ShopStore,
): Promise<ShopStore> {
  return exclusive(async () => {
    const current = await readShopStoreUnlocked();
    return writeShopStoreUnlocked(mutate(current));
  });
}

export function storeBackend() {
  if (process.env.BLOB_READ_WRITE_TOKEN) return "vercel-blob";
  if (process.env.VERCEL) return "ephemeral";
  return "local-file";
}
