import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { MAX_MEDIA_BYTES } from "@/lib/file-kinds";

// Private bucket holding the raw bytes of every upload
const BUCKET = "chat-uploads";

let client: SupabaseClient | null = null;
let bucketReady: Promise<void> | null = null;

// Server-only client: the secret key bypasses Storage RLS, so it must never reach the browser
function getClient(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("SUPABASE_URL or SUPABASE_SECRET_KEY is not configured");
  }
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

// Creates the bucket on first use so a fresh project needs no manual setup
function ensureBucket(): Promise<void> {
  bucketReady ??= (async () => {
    const storage = getClient().storage;
    const { data } = await storage.getBucket(BUCKET);
    if (data) return;
    const { error } = await storage.createBucket(BUCKET, {
      public: false,
      fileSizeLimit: MAX_MEDIA_BYTES,
    });
    if (error && !/already exists/i.test(error.message)) throw error;
  })().catch((err) => {
    bucketReady = null;
    throw err;
  });
  return bucketReady;
}

// Storage keys reject some characters, so keep the name readable but safe
function safeName(fileName: string): string {
  return fileName.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-120) || "file";
}

export async function uploadUserFile(params: {
  userId: string;
  fileName: string;
  bytes: Buffer;
  mediaType: string;
}): Promise<string> {
  await ensureBucket();
  const path = `${params.userId}/${crypto.randomUUID()}/${safeName(params.fileName)}`;
  const { error } = await getClient()
    .storage.from(BUCKET)
    .upload(path, params.bytes, {
      contentType: params.mediaType,
      upsert: false,
    });
  if (error) throw error;
  return path;
}

export async function downloadUserFile(path: string): Promise<Uint8Array> {
  const { data, error } = await getClient().storage.from(BUCKET).download(path);
  if (error || !data) throw error ?? new Error(`Missing file ${path}`);
  return new Uint8Array(await data.arrayBuffer());
}

export async function deleteUserFile(path: string): Promise<void> {
  await getClient().storage.from(BUCKET).remove([path]);
}
