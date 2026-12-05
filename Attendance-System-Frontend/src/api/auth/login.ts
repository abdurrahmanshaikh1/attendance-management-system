import api from "@/config/axios";
import type { Role } from "@/lib/auth";

type Credentials = { email: string; password: string };
type Account = {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  isVerified: boolean;
  role: { name: Role } | null;
  roles?: Role[];
};

export async function login(data: Credentials) {
  const response = await api.post<{ data: { user: Account } }>("/api/auth/login", data);
  return response.data.data.user;
}
