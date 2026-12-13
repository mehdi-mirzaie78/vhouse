import type { AuthProvider } from "@refinedev/core";
import { axiosInstance } from "./axios";
import { extractErrorMessage, S } from "../i18n/fa";
import type { AdminIdentity } from "../lib/adminAccess";

const ADMIN_ME_CACHE_TTL = 15_000;
let adminMeCache: { data: AdminIdentity; expiresAt: number } | null = null;
let adminMeRequest: Promise<AdminIdentity> | null = null;

export function invalidateAdminIdentity() {
  adminMeCache = null;
}

async function fetchAdminMe(force = false): Promise<AdminIdentity> {
  if (!force && adminMeCache && adminMeCache.expiresAt > Date.now()) {
    return adminMeCache.data;
  }
  if (adminMeRequest) return adminMeRequest;

  adminMeRequest = axiosInstance
    .get<AdminIdentity>("/admin/me")
    .then(({ data }) => {
      adminMeCache = {
        data,
        expiresAt: Date.now() + ADMIN_ME_CACHE_TTL,
      };
      return data;
    })
    .catch((err) => {
      adminMeCache = null;
      throw err;
    })
    .finally(() => {
      adminMeRequest = null;
    });

  return adminMeRequest;
}

export const authProvider: AuthProvider = {
  login: async ({ email, password }: { email: string; password: string }) => {
    try {
      await axiosInstance.post("/auth/login", { email: email.trim(), password });
      const me = await fetchAdminMe(true);
      if (!me?.isAdmin) {
        invalidateAdminIdentity();
        await axiosInstance.post("/auth/logout").catch(() => undefined);
        return {
          success: false,
          error: {
            name: S.authErrors.forbiddenTitle,
            message: S.authErrors.adminOnly,
          },
        };
      }
      return { success: true, redirectTo: "/" };
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status === 403) {
        await axiosInstance.post("/auth/logout").catch(() => undefined);
      }
      return {
        success: false,
        error: {
          name: status === 403 ? S.authErrors.forbiddenTitle : S.authErrors.loginFailedTitle,
          message:
            status === 403
              ? S.authErrors.adminOnly
              : extractErrorMessage(error, S.authErrors.invalidCredentials),
        },
      };
    }
  },

  logout: async () => {
    await axiosInstance.post("/auth/logout").catch(() => undefined);
    invalidateAdminIdentity();
    return { success: true, redirectTo: "/login" };
  },

  check: async () => {
    try {
      const me = await fetchAdminMe(true);
      if (!me?.isAdmin) {
        invalidateAdminIdentity();
        return { authenticated: false, redirectTo: "/login" };
      }
      return { authenticated: true };
    } catch {
      return { authenticated: false, redirectTo: "/login" };
    }
  },

  getPermissions: async () => {
    try {
      const me = await fetchAdminMe();
      return me.permissions ?? [];
    } catch {
      return [];
    }
  },

  getIdentity: async () => {
    try {
      const me = await fetchAdminMe();
      return {
        ...me,
        avatar: me.avatarMimeType
          ? `/api/makers/${encodeURIComponent(me.handle ?? "")}/avatar`
          : undefined,
      };
    } catch {
      return null;
    }
  },

  onError: async (error) => {
    const status = (error as { response?: { status?: number } })?.response?.status;
    if (status === 401) {
      invalidateAdminIdentity();
      return { logout: true, redirectTo: "/login" };
    }
    return {};
  },
};
