import type { User } from "./types";

const statuses = { pending_verification: "Pending verification", pending_access: "Pending role", active: "Active", revoked: "Role removed" };

export default function UsersTable({ users, onAssignRole, onEnroll, onRemove }: {
  users: User[];
  onAssignRole?: (user: User) => void;
  onEnroll?: (user: User) => void;
  onRemove?: (user: User) => void;
}) {
  if (!users.length) return <p className="experience-panel text-sm">No people match these filters.</p>;

  const showActions = Boolean(onAssignRole || onEnroll || onRemove);
  return (
    <div className="experience-panel max-w-full overflow-x-auto" role="region" aria-label="People directory" tabIndex={0}>
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="text-[var(--muted)]">
          <tr>
            {["Name", "Email", "Role", "Semester / class", "Verification", "Account status", ...(showActions ? ["Actions"] : [])].map((title) => (
              <th key={title} scope="col" className="p-2">{title}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {users.map((user) => (
            <tr key={user._id} className="border-t border-[var(--border)]">
              <th scope="row" className="p-2 font-medium">{user.firstName} {user.lastName}</th>
              <td className="break-all p-2">{user.email}</td>
              <td className="p-2 capitalize">
                {user.role?.name && user.role.name !== "user" ? user.roles.join(" · ") : "Unassigned"}
              </td>
              <td className="p-2">
                {user.classes.length ? user.classes.map((section) => (
                  <div key={section._id}>{[section.semesterName, section.name, section.section].filter(Boolean).join(" / ")}</div>
                )) : "—"}
              </td>
              <td className="p-2">{user.isVerified ? "Verified" : "Unverified"}</td>
              <td className="p-2">{statuses[user.status]}</td>
              {showActions && <td className="p-2">
                <div className="flex flex-wrap gap-2">
                  {user.canAssign && onAssignRole && <button className="secondary-link" onClick={() => onAssignRole(user)}>Assign Role</button>}
                  {user.canAssign && user.status === "active" && onRemove && <button className="secondary-link" onClick={() => onRemove(user)}>Remove role</button>}
                  {user.role?.name === "student" && user.isVerified && onEnroll && <button className="secondary-link" onClick={() => onEnroll(user)}>Enroll</button>}
                </div>
              </td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
