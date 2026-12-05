import { cookies } from "next/headers";
import { cache } from "react";
import { effectiveRoles, type Role } from "./roleAccess";

export type { Role } from "./roleAccess";

export type User = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber?: string;
  isVerified: boolean;
  role: Role;
  roles: Role[];
  hasFaceDescriptor?: boolean;
};

export const getCurrentUser = cache(async (): Promise<User | null> => {
  const cookieStore = await cookies();
  const sessionCookies = cookieStore.getAll().filter(({ name }) => ["token", "refreshToken"].includes(name));
  if (!sessionCookies.length) return null;

  const backend = process.env.API_BASE_URL || "http://localhost:5000";
  const response = await fetch(new URL("/api/auth/me", backend), {
    headers: { cookie: sessionCookies.map(({ name, value }) => `${name}=${value}`).join("; ") },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Could not check your attendance session.");
  const { data: { user } } = await response.json();
  const role = user.role?.name || "user";
  return {
    id: user._id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phoneNumber: user.phoneNumber,
    isVerified: user.isVerified,
    role,
    roles: effectiveRoles(role, user.roles),
    hasFaceDescriptor: user.hasFaceDescriptor,
  };
});
