import api from "@/config/axios";

export type UpdateProfilePayload = { firstName?: string; lastName?: string; phoneNumber?: string };

export async function updateUser(data: UpdateProfilePayload) {
  return (await api.patch("/api/auth/updateuser", data)).data;
}
