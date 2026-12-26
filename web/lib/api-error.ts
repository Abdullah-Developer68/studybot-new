import type { ApiErrorBody, ApiErrorCode } from "@/types/api";

export function apiError(
  status: number,
  code: ApiErrorCode,
  message: string,
  headers?: Record<string, string>,
) {
  const body: ApiErrorBody = { error: { code, message } };
  return Response.json(body, { status, headers });
}
