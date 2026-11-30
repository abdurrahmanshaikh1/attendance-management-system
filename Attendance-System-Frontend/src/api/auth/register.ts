import api from "@/config/axios";

export type Registration = {
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  password: string;
  faceDescriptor: number[];
};

export async function register(data: Registration) {
  const response = await api.post("/api/auth/register", data);
  return response.data;
}
