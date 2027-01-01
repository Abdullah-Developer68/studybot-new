import { APICallError } from "ai";
import type { ApiErrorBody, ApiErrorCode } from "@/types/api";

type ChatError = { code: ApiErrorCode | null; message: string };

// useChat reports failed requests as an APICallError with the raw JSON body
export function readChatError(error: Error): ChatError {
  if (APICallError.isInstance(error) && error.responseBody) {
    try {
      const body = JSON.parse(error.responseBody) as Partial<ApiErrorBody>;
      if (body.error) return body.error;
    } catch {
      // Not our JSON, for example a platform error page
    }
    return { code: null, message: "Something went wrong. Please try again." };
  }
  if (error instanceof TypeError) {
    return { code: null, message: "Connection lost. Check your internet." };
  }
  return { code: null, message: error.message };
}
