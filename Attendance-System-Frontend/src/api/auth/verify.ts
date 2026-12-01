import api from "@/config/axios";

export async function verifyUser(token: string) {
  const response = await api.post<{ success: true; claimAvailable?: boolean; requiresCurrentPassword?: boolean; claimBlocked?: string }>(
    "/api/auth/verify", { token },
  );
  return response.data;
}
