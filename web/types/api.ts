// Every REST error is sent as { error: { code, message } }
export type ApiErrorCode =
  | "ALREADY_ANSWERED"
  | "BAD_REQUEST"
  | "INSUFFICIENT_CREDITS"
  | "MODEL_LOCKED"
  | "MODEL_NOT_FOUND"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "REASONING_LOCKED"
  | "SERVER_ERROR"
  | "UNAUTHORIZED";

export type ApiErrorBody = {
  error: { code: ApiErrorCode; message: string };
};
