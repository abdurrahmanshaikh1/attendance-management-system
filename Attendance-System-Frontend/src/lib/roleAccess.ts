export type Role = "admin" | "user" | "teacher" | "student" | "manager";

export function effectiveRoles(primary: Role, names?: readonly Role[]): Role[] {
  if (primary === "manager" && names?.includes("admin")) return [primary, "admin"];
  if (primary === "admin" && names?.includes("manager")) return [primary, "manager"];
  return [primary];
}

export function signInDestination(primary: Role, roles: readonly Role[], verified: boolean, requested: string | null) {
  if (!verified) return "/un-verified";
  const home = primary === "student" ? "/" : primary === "user" ? "/unauthorized" : "/" + primary;
  if (!requested?.startsWith("/") || requested.startsWith("//") || requested.includes("\\")) return home;
  const pathname = new URL(requested, "https://attendance.invalid").pathname;
  const allowed = roles.some(role => {
    if (role === "student") return ["/", "/attendance", "/leaves"].includes(pathname);
    if (role === "user") return false;
    return pathname === "/" + role || pathname.startsWith("/" + role + "/");
  });
  return allowed ? requested : home;
}
