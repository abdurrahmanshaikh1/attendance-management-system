import axios from "axios";

const api = axios.create({
  headers: { "Content-Type": "application/json" },
  withCredentials: true,
});

const authEndpoints = new Set([
  "/api/auth/login", "/api/auth/register", "/api/auth/verify",
  "/api/auth/claim-authorized",
  "/api/auth/refresh", "/api/auth/logout", "/api/auth/resend-verification",
  "/api/auth/enroll-face", "/api/auth/change-password",
  "/api/auth/forgot-password", "/api/auth/reset-password",
]);
let refresh: Promise<unknown> | undefined;

api.interceptors.response.use(undefined, async (error) => {
  const request = error.config;
  if (error.response?.status === 401 && request && !request.sessionRetried && !authEndpoints.has(request.url)) {
    request.sessionRetried = true;
    try {
      refresh ??= api.post("/api/auth/refresh").finally(() => { refresh = undefined; });
      await refresh;
      return api.request(request);
    } catch (refreshError) {
      if (typeof window !== "undefined" && axios.isAxiosError(refreshError) && refreshError.response?.status === 401) {
        const login = new URL("/login", window.location.origin);
        login.searchParams.set("redirect", window.location.pathname + window.location.search);
        window.location.replace(login);
        throw new Error("Your session expired. Sign in again.");
      }
      throw refreshError;
    }
  }
  const message = error.response?.data?.message;
  if (typeof message === "string") error.message = message;
  throw error;
});

export default api;
