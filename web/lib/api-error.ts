import axios from "axios";

// The message an API sent with an error, or a general one
export function apiErrorMessage(err: unknown, fallback: string): string {
  if (!axios.isAxiosError(err)) return fallback;
  // The host can refuse a big file before our API sees it (Vercel stops at 4.5 MB)
  if (err.response?.status === 413)
    return "This file is too big to upload here. Try a smaller one.";
  let data: unknown = err.response?.data;
  // Downloads arrive as raw bytes, also when they are an error
  if (data instanceof ArrayBuffer) {
    try {
      data = JSON.parse(new TextDecoder().decode(data));
    } catch {
      return fallback;
    }
  }
  const message = (data as { error?: { message?: unknown } } | undefined)?.error
    ?.message;
  return typeof message === "string" && message.trim() ? message : fallback;
}
