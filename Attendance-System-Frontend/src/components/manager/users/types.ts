export interface UserRole {
    _id: string;
    name: string;
    description: string;
}

export interface User {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
    isVerified: boolean;
    role?: Pick<UserRole, "_id" | "name">;
    roles: string[];
    classes: { _id: string; name: string; section?: string; semesterName?: string }[];
    status: "pending_verification" | "pending_access" | "active" | "revoked";
    canAssign: boolean;
}

export interface UsersApiResponse {
    data: User[];
    total: number;
    page: number;
    totalPages: number;
}
