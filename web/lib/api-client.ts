import axios from "axios";

// Shared axios instance for all client-server REST API calls
export const api = axios.create({
  baseURL: "/api",
  headers: { "Content-Type": "application/json" },
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const status = axios.isAxiosError(error)
      ? error.response?.status
      : undefined;
    const code = axios.isAxiosError(error)
      ? error.response?.data?.error?.code
      : undefined;
    if (
      typeof window !== "undefined" &&
      (status === 401 ||
        code === "UNAUTHORIZED" ||
        code === "REAUTH_REQUIRED") &&
      window.location.pathname !== "/" &&
      !window.location.pathname.startsWith("/pricing") &&
      !window.location.pathname.startsWith("/share") &&
      !window.location.pathname.startsWith("/sign-in") &&
      !window.location.pathname.startsWith("/sign-up")
    ) {
      const next = encodeURIComponent(window.location.pathname);
      const target = new URL(
        `/sign-in?expired=1&next=${next}`,
        window.location.origin,
      ).toString();
      window.location.assign(target);
    }
    return Promise.reject(error);
  },
);
