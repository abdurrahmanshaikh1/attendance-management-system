import api from "@/config/axios";

export async function verifyUser(input: { token: string; password?: string }) {
  const response = await api.post<{
    success: true;
    claimAvailable?: boolean;
    requiresCurrentPassword?: boolean;
    claimBlocked?: string;
    pendingAccess?: boolean;
    role?: string;
  }>("/api/auth/verify", input);
  return response.data;
}
