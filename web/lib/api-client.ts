import axios from "axios";
import type { ApiErrorBody } from "@/types/api";

// Same origin, so the browser sends the session cookie by itself
export const api = axios.create({ baseURL: "/api" });

// A full page load, so nothing of the old session stays in memory
export function goToSignIn() {
  const next = encodeURIComponent(window.location.pathname);
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/sign-in?next=${next}`);
}

api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (axios.isAxiosError<ApiErrorBody>(error)) {
      if (error.response?.data?.error?.code === "UNAUTHORIZED") goToSignIn();
    }
    return Promise.reject(error);
  },
);
