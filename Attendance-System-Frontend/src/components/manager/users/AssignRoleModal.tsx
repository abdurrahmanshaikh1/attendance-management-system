'use client';

import React from 'react';
import { X, ShieldCheck } from 'lucide-react';

interface Role {
    _id: string;
    name: string;
    description: string;
}

interface AssignRoleModalProps {
    userName: string;
    userId: string;
    currentRoleId: string;
    roles: Role[];
    isLoading: boolean;
    error?: string;
    onClose: () => void;
    onSave: (userId: string, roleId: string) => void;
}

const inputCls =
    'w-full bg-[var(--surface)] border border-[rgba(91,125,144,0.3)] rounded-lg px-3 py-2.5 text-sm text-[var(--foreground)] focus:outline-none focus:border-[rgba(112,225,204,0.4)] focus:bg-[var(--background)] transition-all';
const labelCls =
    'block text-[10px] font-semibold tracking-widest uppercase text-[var(--muted)] mb-1.5';

export default function AssignRoleModal({
    userName,
    userId,
    currentRoleId,
    roles,
    isLoading,
    error,
    onClose,
    onSave,
}: AssignRoleModalProps) {
    const [selectedRole, setSelectedRole] = React.useState(currentRoleId);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-black/70 backdrop-blur-sm"
                onClick={onClose}
            />

            <div className="relative w-full max-w-md bg-[var(--surface)] rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.6)] border border-[rgba(112,225,204,0.08)] overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-[rgba(91,125,144,0.3)]">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-[rgba(112,225,204,0.12)]">
                            <ShieldCheck size={18} className="text-[var(--primary)]" />
                        </div>
                        <div>
                            <h2 className="text-base font-bold text-[var(--foreground)]">
                                Assign Role
                            </h2>
                            <p className="text-xs text-[var(--muted)] mt-0.5">
                                For <span className="text-[var(--primary)] font-medium">{userName}</span>
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="w-8 h-8 flex items-center justify-center rounded-lg bg-[var(--surface-secondary)] text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* Body */}
                <div className="px-6 py-5">
                    <div>
                        <label className={labelCls}>Select Role</label>
                        <select
                            className={inputCls}
                            value={selectedRole}
                            onChange={(e) => setSelectedRole(e.target.value)}
                        >
                            <option value="">— Select a Role —</option>
                            {roles.map((role) => (
                                <option key={role._id} value={role._id}>
                                    {role.name.charAt(0).toUpperCase() + role.name.slice(1)}
                                    {role.description ? ` – ${role.description}` : ''}
                                </option>
                            ))}
                        </select>
                    </div>
                    {selectedRole && (
                        <p className="mt-3 text-xs text-[var(--muted)]">
                            Selected:{' '}
                            <span className="text-[var(--primary)] font-semibold">
                                {roles.find((r) => r._id === selectedRole)?.name}
                            </span>
                        </p>
                    )}
                </div>

                {error && <p role="alert" className="px-6 pb-4 text-sm">{error}</p>}
                {/* Footer */}
                <div className="px-6 pb-6 flex gap-3">
                    <button
                        onClick={onClose}
                        className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-[var(--muted)] border border-[rgba(91,125,144,0.4)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] transition-all"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={() => onSave(userId, selectedRole)}
                        disabled={!selectedRole || isLoading}
                        className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-[var(--primary)] to-[#279d98] hover:-translate-y-px hover:shadow-[0_8px_24px_rgba(39,157,152,0.35)] transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-none"
                    >
                        {isLoading ? 'Saving…' : 'Save Role'}
                    </button>
                </div>
            </div>
        </div>
    );
}
