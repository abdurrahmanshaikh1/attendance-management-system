'use client';

import React, { useState, useMemo } from 'react';
import { Plus, Trash2, X, CalendarDays, Globe, MapPin, School, CalendarOff } from 'lucide-react';
import { useSemesters } from '@/features/semester/hooks/useSemesterApi';
import {
  useGetHolidays,
  useCreateHoliday,
  useDeleteHoliday,
  type CreateHolidayPayload,
  type Holiday,
} from '@/features/holiday/hooks/useHolidayApi';

/* ─── type badges ──────────────────────────────────────────────────── */
const TYPE_CONFIG = {
  national: {
    label: 'National',
    icon: <Globe size={11} />,
    color: '#70e1cc',
    bg: 'rgba(112,225,204,0.12)',
    border: 'rgba(112,225,204,0.25)',
  },
  regional: {
    label: 'Regional',
    icon: <MapPin size={11} />,
    color: '#68fadd',
    bg: 'rgba(104,250,221,0.10)',
    border: 'rgba(104,250,221,0.20)',
  },
  college: {
    label: 'College',
    icon: <School size={11} />,
    color: '#ffd966',
    bg: 'rgba(255,217,102,0.10)',
    border: 'rgba(255,217,102,0.20)',
  },
} as const;

function TypeBadge({ type }: { type: 'national' | 'regional' | 'college' }) {
  const cfg = TYPE_CONFIG[type];
  return (
    <span
      className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider border"
      style={{ color: cfg.color, background: cfg.bg, borderColor: cfg.border }}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

/* ─── holiday modal ────────────────────────────────────────────────── */
interface ModalProps {
  semesterList: { _id: string; name: string }[];
  selectedSemesterId: string;
  onClose: () => void;
  onSave: (data: CreateHolidayPayload) => void;
  isSaving: boolean;
}

function HolidayModal({ semesterList, selectedSemesterId, onClose, onSave, isSaving }: ModalProps) {
  const [form, setForm] = useState<CreateHolidayPayload>({
    name: '',
    date: '',
    semester: selectedSemesterId || (semesterList[0]?._id ?? ''),
    type: 'college',
  });

  const inputCls =
    'w-full bg-[var(--surface)] border border-[rgba(91,125,144,0.3)] rounded-lg px-3 py-2.5 text-sm text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[rgba(112,225,204,0.4)] focus:bg-[var(--background)] transition-all';
  const labelCls = 'block text-[10px] font-semibold tracking-widest uppercase text-[var(--muted)] mb-1.5';

  const isValid = form.name.trim() && form.date && form.semester;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full max-w-md bg-[var(--surface)] rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.6)] border border-[rgba(112,225,204,0.08)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-[rgba(91,125,144,0.3)]">
          <div>
            <h2 className="text-base font-bold text-[var(--foreground)]">Add New Holiday</h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">Fill in the holiday details below</p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-[var(--surface-secondary)] text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-6 py-5 flex flex-col gap-4">
          {/* Name */}
          <div>
            <label className={labelCls}>Holiday Name</label>
            <input
              className={inputCls}
              placeholder="e.g. Republic Day"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>

          {/* Date + Semester row */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Date</label>
              <input
                type="date"
                className={inputCls}
                value={form.date}
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                style={{ colorScheme: 'dark' }}
              />
            </div>
            <div>
              <label className={labelCls}>Semester</label>
              <select
                className={inputCls}
                value={form.semester}
                onChange={(e) => setForm((f) => ({ ...f, semester: e.target.value }))}
              >
                <option value="">— Select —</option>
                {semesterList.map((s: { _id: string; name: string }) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Type toggle */}
          <div>
            <label className={labelCls}>Holiday Type</label>
            <div className="flex gap-2">
              {(['national', 'regional', 'college'] as const).map((t) => {
                const cfg = TYPE_CONFIG[t];
                const active = form.type === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, type: t }))}
                    className="flex-1 py-2 rounded-full text-xs font-semibold border transition-all"
                    style={{
                      color: active ? cfg.color : '#a3b5c2',
                      background: active ? cfg.bg : 'rgba(91,125,144,0.1)',
                      borderColor: active ? cfg.border : 'rgba(91,125,144,0.3)',
                      boxShadow: active ? `0 0 12px ${cfg.color}25` : 'none',
                    }}
                  >
                    {cfg.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 pb-6 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-[var(--muted)] border border-[rgba(91,125,144,0.4)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] transition-all"
          >
            Cancel
          </button>
          <button
            onClick={() => onSave(form)}
            disabled={!isValid || isSaving}
            className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-[var(--primary)] to-[#279d98] hover:-translate-y-px hover:shadow-[0_8px_24px_rgba(39,157,152,0.35)] transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-none"
          >
            {isSaving ? 'Creating…' : 'Create Holiday'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── stat chip ────────────────────────────────────────────────────── */
function StatChip({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="bg-[var(--surface)] rounded-lg px-5 py-2.5 flex items-center gap-2.5 border border-[rgba(91,125,144,0.2)]">
      <span className="text-xl font-bold" style={{ color }}>
        {value}
      </span>
      <span className="text-xs text-[var(--muted)]">{label}</span>
    </div>
  );
}

/* ─── format date ──────────────────────────────────────────────────── */
function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

/* ─── resolve semester name ────────────────────────────────────────── */
function semesterName(sem: Holiday['semester'], list: { _id: string; name: string }[]) {
  if (typeof sem === 'object' && sem !== null && 'name' in sem) return sem.name;
  const found = list.find((s) => s._id === sem);
  return found?.name ?? String(sem ?? '—');
}

/* ─── main page ────────────────────────────────────────────────────── */
export default function HolidaysPage() {
  const { data: semestersData } = useSemesters();

  const semesterList = useMemo(() => {
    if (!semestersData) return [];
    return semestersData;
  }, [semestersData]);

  const [selectedSemesterId, setSelectedSemesterId] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // Use first semester by default once list loads
  const activeSemesterId = selectedSemesterId || semesterList[0]?._id || '';

  const { data: holidaysData, isPending } = useGetHolidays(activeSemesterId);
  const { mutate: createMutate, isPending: isCreating } = useCreateHoliday();
  const { mutate: deleteMutate, isPending: isDeleting } = useDeleteHoliday(activeSemesterId);

  const holidays: Holiday[] = useMemo(() => {
    if (!holidaysData) return [];
    return holidaysData;
  }, [holidaysData]);

  const stats = useMemo(() => ({
    total: holidays.length,
    national: holidays.filter((h) => h.type === 'national').length,
    regional: holidays.filter((h) => h.type === 'regional').length,
    college: holidays.filter((h) => h.type === 'college').length,
  }), [holidays]);

  const handleSave = (data: CreateHolidayPayload) => {
    createMutate(data, { onSuccess: () => setShowModal(false) });
  };

  const handleDelete = (id: string) => {
    deleteMutate(id, { onSuccess: () => setDeleteId(null) });
  };

  return (
    <div>
      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-[28px] font-bold text-[var(--foreground)] tracking-tight">Holidays</h1>
          <p className="text-sm text-[var(--muted)] mt-1">Manage academic holidays by semester</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-[var(--primary)] to-[#279d98] hover:-translate-y-px hover:shadow-[0_8px_24px_rgba(39,157,152,0.35)] transition-all"
        >
          <Plus size={15} /> Add Holiday
        </button>
      </div>

      {/* ── Stats ──────────────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-3 mb-5">
        <StatChip label="Total Holidays" value={stats.total} color="#e9f2f5" />
        <StatChip label="National" value={stats.national} color="#70e1cc" />
        <StatChip label="Regional" value={stats.regional} color="#68fadd" />
        <StatChip label="College" value={stats.college} color="#ffd966" />
      </div>

      {/* ── Semester filter ─────────────────────────────────────────── */}
      <div className="mb-5 flex items-center gap-3">
        <div className="relative">
          <CalendarDays size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none" />
          <select
            value={selectedSemesterId || semesterList[0]?._id || ''}
            onChange={(e) => setSelectedSemesterId(e.target.value)}
            className="bg-[var(--surface)] border border-transparent rounded-lg pl-9 pr-8 py-2.5 text-sm text-[var(--foreground)] focus:outline-none focus:bg-[var(--surface-secondary)] focus:border-[rgba(112,225,204,0.25)] transition-all appearance-none cursor-pointer"
          >
            {semesterList.map((s: { _id: string; name: string }) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ── Table ──────────────────────────────────────────────────── */}
      <div className="bg-[var(--surface)] rounded-xl p-6 border border-[rgba(91,125,144,0.15)]">
        {isPending ? (
          <div className="flex items-center justify-center py-16">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[rgba(112,225,204,1)]" />
            <span className="ml-3 text-[var(--muted)] text-sm font-medium tracking-wide">Loading holidays…</span>
          </div>
        ) : holidays.length === 0 ? (
          /* Empty state */
          <div className="flex flex-col items-center justify-center py-16 gap-4">
            <div className="w-16 h-16 rounded-full bg-[rgba(112,225,204,0.08)] flex items-center justify-center">
              <CalendarOff size={28} className="text-[var(--muted)]" />
            </div>
            <div className="text-center">
              <p className="text-[var(--foreground)] font-semibold text-base">No holidays found</p>
              <p className="text-[var(--muted)] text-sm mt-1">
                No holidays have been added for this semester yet.
              </p>
            </div>
            <button
              onClick={() => setShowModal(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-[var(--primary)] to-[#279d98] hover:-translate-y-px hover:shadow-[0_8px_24px_rgba(39,157,152,0.35)] transition-all"
            >
              <Plus size={14} /> Add First Holiday
            </button>
          </div>
        ) : (
          <table className="w-full border-separate border-spacing-y-1">
            <thead>
              <tr>
                {['Holiday Name', 'Date', 'Type', 'Semester', 'Actions'].map((h) => (
                  <th
                    key={h}
                    className="text-left text-[11px] font-semibold tracking-[0.06em] uppercase text-[var(--muted)] px-3 py-2.5"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {holidays.map((holiday) => (
                <tr
                  key={holiday._id}
                  className="bg-[var(--surface)] hover:bg-[var(--surface-secondary)] transition-colors group"
                >
                  <td className="px-3 py-3 rounded-l-lg">
                    <span className="font-medium text-[13px] text-[var(--foreground)]">{holiday.name}</span>
                  </td>
                  <td className="px-3 py-3 text-[13px] text-[var(--muted)] font-mono">
                    {formatDate(holiday.date)}
                  </td>
                  <td className="px-3 py-3">
                    <TypeBadge type={holiday.type} />
                  </td>
                  <td className="px-3 py-3">
                    <span className="text-xs font-medium px-2 py-1 rounded bg-[#242434] text-[var(--muted)]">
                      {semesterName(holiday.semester, semesterList)}
                    </span>
                  </td>
                  <td className="px-3 py-3 rounded-r-lg">
                    <button
                      onClick={() => setDeleteId(holiday._id)}
                      title="Delete Holiday"
                      className="w-8 h-8 flex items-center justify-center rounded-lg bg-[rgba(255,113,108,0.08)] text-[#ff716c] hover:bg-[rgba(255,113,108,0.15)] hover:scale-105 transition-all"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ── Add Holiday Modal ───────────────────────────────────────── */}
      {showModal && (
        <HolidayModal
          semesterList={semesterList}
          selectedSemesterId={activeSemesterId}
          onClose={() => setShowModal(false)}
          onSave={handleSave}
          isSaving={isCreating}
        />
      )}

      {/* ── Delete Confirm Modal ────────────────────────────────────── */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setDeleteId(null)}
          />
          <div className="relative w-full max-w-sm bg-[var(--surface)] rounded-2xl p-6 border border-[rgba(255,113,108,0.15)] shadow-[0_24px_80px_rgba(0,0,0,0.6)]">
            <div className="w-12 h-12 rounded-full bg-[rgba(255,113,108,0.12)] flex items-center justify-center mx-auto mb-4">
              <Trash2 size={22} className="text-[#ff716c]" />
            </div>
            <h3 className="text-base font-bold text-[var(--foreground)] text-center">Delete Holiday?</h3>
            <p className="text-sm text-[var(--muted)] text-center mt-1 mb-5">
              This will permanently remove{' '}
              <span className="text-[var(--foreground)] font-semibold">
                {holidays.find((h) => h._id === deleteId)?.name ?? 'this holiday'}
              </span>{' '}
              from the system.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeleteId(null)}
                className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-[var(--muted)] border border-[rgba(91,125,144,0.4)] hover:bg-[var(--surface-secondary)] transition-all"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(deleteId)}
                disabled={isDeleting}
                className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-[#ff716c] to-[#ff928c] hover:-translate-y-px hover:shadow-[0_8px_24px_rgba(255,113,108,0.3)] transition-all disabled:opacity-50"
              >
                {isDeleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
