'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from "@tanstack/react-query";
import api from "@/config/axios";
import { Search, Users } from 'lucide-react';
import { useGetAllUsers, useUpdateRole } from '@/features/user/hooks/useUserApi';
import { useGetClasses } from '@/features/class/hooks/useClassApi';
import { useGetCourses } from '@/features/course/hooks/useCourseApi';
import { useEnrollStudent } from '@/features/enrollment/hooks/useEnrollmentApi';
import type { User } from './users/types';
import UsersTable from './users/UsersTable';
import AssignRoleModal from './users/AssignRoleModal';
import EnrollStudentModal from './users/EnrollStudentModal';
import Pagination from './users/Pagination';

/* ─── static fallback roles (populated from API if available) ──────── */
type AssignableRole = { _id: string; name: string; description: string };

const LIMIT = 10;

export default function UsersPage() {
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const [searchInput, setSearchInput] = useState('');

    /* ── API ──────────────────────────────────────────────────────────── */
    const { data, isPending, isError } = useGetAllUsers({ page, limit: LIMIT, search });
    const { mutate: assignRoleMutate, isPending: isAssigning } = useUpdateRole();
    const { data: fetchedClassesData } = useGetClasses();
    const { data: fetchedCoursesData } = useGetCourses();
    const { mutate: enrollStudentMutate, isPending: isEnrolling } = useEnrollStudent();
    

    /* ── Derived data ─────────────────────────────────────────────────── */
    const users: User[] = useMemo(() => {
        if (!data) return [];
        if (Array.isArray(data)) return data;
        if (data.data && Array.isArray(data.data)) return data.data;
        return [];
    }, [data]);

    const total: number = data?.total ?? data?.count ?? users.length;
    const totalPages: number = data?.totalPages ?? Math.ceil(total / LIMIT);

    const verifiedCount = users.filter((u) => u.isVerified).length;

    const backendClasses = useMemo(() => {
        if (!fetchedClassesData) return [];
        return Array.isArray(fetchedClassesData) ? fetchedClassesData : (fetchedClassesData.data || []);
    }, [fetchedClassesData]);

    const backendCourses = useMemo(() => {
        if (!fetchedCoursesData) return [];
        if (Array.isArray(fetchedCoursesData)) return fetchedCoursesData;
        if (fetchedCoursesData.courses) return fetchedCoursesData.courses;
        return fetchedCoursesData.data || [];
    }, [fetchedCoursesData]);

    const { data: availableRoles = [] } = useQuery({
        queryKey: ["assignable-roles"],
        queryFn: async () => (await api.get<{ data: AssignableRole[] }>("/api/role")).data.data,
    });


    /* ── Modal state ──────────────────────────────────────────────────── */
    const [assignTarget, setAssignTarget] = useState<User | null>(null);
    const [enrollTarget, setEnrollTarget] = useState<User | null>(null);

    /* ── Handlers ─────────────────────────────────────────────────────── */
    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        setSearch(searchInput);
        setPage(1);
    };

    const handleAssignSave = (userId: string, roleId: string) => {
        assignRoleMutate(
            { userId, roleId },
            {
                onSuccess: () => setAssignTarget(null),
            }
        );
    };

    const handleEnroll = (payload: {
        student: string;
        classId: string;
        courseId?: string | null;
        status: 'active' | 'dropped' | 'completed';
    }) => {
        enrollStudentMutate(payload, {
            onSuccess: () => setEnrollTarget(null),
        });
    };

    /* ── Loading ──────────────────────────────────────────────────────── */
    if (isPending) {
        return (
            <div className="flex items-center justify-center h-64 gap-3">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--primary)]" />
                <span className="text-[var(--muted)] text-sm font-medium tracking-wide">
                    Loading users…
                </span>
            </div>
        );
    }

    /* ── Error ────────────────────────────────────────────────────────── */
    if (isError) {
        return (
            <div className="flex items-center justify-center h-64">
                <p className="text-[#ff716c] text-sm">Failed to load users. Please try again.</p>
            </div>
        );
    }

    return (
        <div>
            {/* Header */}
            <div className="flex items-start justify-between mb-6">
                <div>
                    <h1 className="text-[28px] font-bold text-[var(--foreground)] tracking-tight">Users</h1>
                    <p className="text-sm text-[var(--muted)] mt-1">
                        Manage all users and assign their roles
                    </p>
                </div>
            </div>

            {/* Stats chips */}
            <div className="flex gap-3 mb-5 flex-wrap">
                <div className="bg-[var(--surface)] rounded-lg px-5 py-2.5 flex items-center gap-2.5">
                    <Users size={15} className="text-[var(--primary)]" />
                    <span className="text-xl font-bold text-[var(--foreground)]">{total}</span>
                    <span className="text-xs text-[var(--muted)]">Total Users</span>
                </div>
                <div className="bg-[var(--surface)] rounded-lg px-5 py-2.5 flex items-center gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-[var(--success)] shrink-0" />
                    <span className="text-xl font-bold text-[var(--foreground)]">{verifiedCount}</span>
                    <span className="text-xs text-[var(--muted)]">Verified (this page)</span>
                </div>
            </div>

            {/* Search */}
            <form onSubmit={handleSearch} className="flex items-center gap-3 mb-5">
                <div className="relative max-w-xs w-full">
                    <Search
                        size={15}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none"
                    />
                    <input
                        className="w-full bg-[var(--surface)] border border-transparent rounded-lg pl-9 pr-3 py-2.5 text-sm text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:bg-[var(--surface-secondary)] focus:border-[rgba(112,225,204,0.25)] transition-all"
                        placeholder="Search by name or email…"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                    />
                </div>
                <button
                    type="submit"
                    className="px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-[var(--primary)] to-[#279d98] hover:-translate-y-px hover:shadow-[0_8px_24px_rgba(39,157,152,0.35)] transition-all"
                >
                    Search
                </button>
                {search && (
                    <button
                        type="button"
                        onClick={() => {
                            setSearch('');
                            setSearchInput('');
                            setPage(1);
                        }}
                        className="px-4 py-2.5 rounded-lg text-sm font-semibold text-[var(--muted)] border border-[rgba(91,125,144,0.4)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] transition-all"
                    >
                        Clear
                    </button>
                )}
            </form>

            {/* Table */}
            <UsersTable users={users} onAssignRole={setAssignTarget} onEnroll={setEnrollTarget} />

            {/* Pagination */}
            {total > 0 && (
                <Pagination
                    page={page}
                    totalPages={totalPages}
                    total={total}
                    limit={LIMIT}
                    onPageChange={setPage}
                />
            )}

            {/* Assign Role Modal */}
            {assignTarget && (
                <AssignRoleModal
                    userName={`${assignTarget.firstName} ${assignTarget.lastName}`}
                    userId={assignTarget._id}
                    currentRoleId={assignTarget.role?._id ?? ''}
                    roles={availableRoles}
                    isLoading={isAssigning}
                    onClose={() => setAssignTarget(null)}
                    onSave={handleAssignSave}
                />
            )}

            {/* Enroll Student Modal */}
            {enrollTarget && (
                <EnrollStudentModal
                    student={enrollTarget}
                    classes={backendClasses}
                    courses={backendCourses}
                    isLoading={isEnrolling}
                    onClose={() => setEnrollTarget(null)}
                    onEnroll={handleEnroll}
                />
            )}
        </div>
    );
}
