import axios from "axios";

// Shared axios instance for all client-server REST API calls
export const api = axios.create({
  baseURL: "/api",
  headers: { "Content-Type": "application/json" },
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const code = axios.isAxiosError(error)
      ? error.response?.data?.error?.code
      : undefined;
    if (
      typeof window !== "undefined" &&
      (code === "UNAUTHORIZED" || code === "REAUTH_REQUIRED") &&
      window.location.pathname !== "/" &&
      !window.location.pathname.startsWith("/pricing") &&
      !window.location.pathname.startsWith("/share") &&
      !window.location.pathname.startsWith("/sign-in") &&
      !window.location.pathname.startsWith("/sign-up")
    ) {
      const next = encodeURIComponent(window.location.pathname);
      window.location.assign(`/sign-in?expired=1&next=${next}`);
    }
    return Promise.reject(error);
  },
);
