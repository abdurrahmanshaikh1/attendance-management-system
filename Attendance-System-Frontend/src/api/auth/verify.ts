import api from "@/config/axios";

export async function verifyUser(token: string) {
  const response = await api.post("/api/auth/verify", { token });
  return response.data;
}
