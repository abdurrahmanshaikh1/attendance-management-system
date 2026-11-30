import api from "@/config/axios";

export async function logout() {
  await api.post("/api/auth/logout");
}
