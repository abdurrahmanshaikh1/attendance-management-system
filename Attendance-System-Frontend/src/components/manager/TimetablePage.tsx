'use client';

import React, { useState, useMemo } from 'react';
import {
  Plus, Trash2, X, CalendarDays, List, Grid3X3,
  AlertTriangle, Clock, BookOpen, MapPin, Sparkles, User, Users
} from 'lucide-react';
import { useSemesters } from '@/features/semester/hooks/useSemesterApi';
import {
  useTimetableSlots,
  useCreateSlot,
  useDeleteSlot,
  useGenerateLectures,
} from '@/features/timeTable/hooks/useTimeTableHooks';
import * as api from '@/api/index';
import { useQuery } from '@tanstack/react-query';

/* ─── Types ─────────────────────────────────────────────────────────── */
interface TimetableSlot {
  _id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string;
  course?: { _id: string; name: string; code: string } | string;
  teacher?: { _id: string; firstName?: string; lastName?: string; name?: string; email?: string } | string;
  class?: { _id: string; name?: string; className?: string; section?: string } | string;
  semester: string;
}

interface CreateSlotPayload {
  course: string;
  class: string;
  teacher: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string;
  semester: string;
}

/* ─── Constants ─────────────────────────────────────────────────────── */
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOURS = Array.from({ length: 11 }, (_, i) => i + 8); // 8–18

const DAY_COLORS: Record<string, { bg: string; border: string; text: string; block: string }> = {
  Sunday:    { bg: 'rgba(255,113,108,0.10)', border: 'rgba(255,113,108,0.28)', text: '#ff716c', block: '#ff716c' },
  Monday:    { bg: 'rgba(112,225,204,0.10)', border: 'rgba(112,225,204,0.28)', text: '#70e1cc', block: '#70e1cc' },
  Tuesday:   { bg: 'rgba(104,250,221,0.08)', border: 'rgba(104,250,221,0.25)', text: '#68fadd', block: '#68fadd' },
  Wednesday: { bg: 'rgba(255,209,102,0.08)', border: 'rgba(255,209,102,0.25)', text: '#ffd166', block: '#ffd166' },
  Thursday:  { bg: 'rgba(100,210,255,0.08)', border: 'rgba(100,210,255,0.25)', text: '#64d2ff', block: '#64d2ff' },
  Friday:    { bg: 'rgba(255,160,100,0.08)', border: 'rgba(255,160,100,0.25)', text: '#ffa064', block: '#ffa064' },
  Saturday:  { bg: 'rgba(200,182,255,0.10)', border: 'rgba(200,182,255,0.28)', text: '#c8b6ff', block: '#c8b6ff' },
};

const COURSE_COLORS = [
  '#70e1cc','#68fadd','#ffd166','#ff716c','#64d2ff','#ffa064','#c8b6ff',
  '#ff9de2','#a0ffb6','#ff6eb4',
];

/* ─── Helpers ───────────────────────────────────────────────────────── */
function courseName(slot: TimetableSlot) {
  if (!slot.course) return '—';
  if (typeof slot.course === 'object') return slot.course.name;
  return slot.course;
}
function courseCode(slot: TimetableSlot) {
  if (!slot.course || typeof slot.course !== 'object') return '';
  return slot.course.code;
}
function teacherName(slot: TimetableSlot) {
  if (!slot.teacher) return '—';
  if (typeof slot.teacher === 'object') {
    const t = slot.teacher;
    if (t.name) return t.name;
    if (t.firstName || t.lastName) return `${t.firstName || ''} ${t.lastName || ''}`.trim();
    if (t.email) return t.email.split('@')[0] || t.email;
    return 'Unknown Teacher';
  }
  return slot.teacher;
}
function classNameStr(slot: TimetableSlot) {
  if (!slot.class) return '—';
  if (typeof slot.class === 'object') {
    const c = slot.class;
    const baseName = c.name || c.className;
    if (baseName && c.section) return `${baseName} (${c.section})`;
    if (baseName) return baseName;
    if (c.section) return c.section;
    return 'Unknown Class';
  }
  return slot.class;
}
function timeToMinutes(t: string) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

/* ─── Input / Label common styles ───────────────────────────────────── */
const inputCls =
  'w-full bg-[var(--surface)] border border-[rgba(91,125,144,0.35)] rounded-lg px-3 py-2.5 text-sm text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[rgba(112,225,204,0.45)] transition-all';
const labelCls = 'block text-[10px] font-semibold tracking-widest uppercase text-[var(--muted)] mb-1.5';

/* ─── Add Slot Modal ────────────────────────────────────────────────── */
interface AddSlotModalProps {
  semesterId: string;
  courses: { _id: string; name: string; code: string }[];
  classes: { _id: string; name?: string; className?: string; section?: string }[];
  teachers: { _id: string; firstName?: string; lastName?: string; name?: string; email?: string }[];
  onClose: () => void;
  onSave: (data: CreateSlotPayload) => void;
  isSaving: boolean;
}
function AddSlotModal({ semesterId, courses, classes, teachers, onClose, onSave, isSaving }: AddSlotModalProps) {
  const [form, setForm] = useState<CreateSlotPayload>({
    course: courses[0]?._id ?? '',
    class: classes[0]?._id ?? '',
    teacher: teachers[0]?._id ?? '',
    dayOfWeek: 1, // Monday
    startTime: '09:00',
    endTime: '10:00',
    room: '',
    semester: semesterId,
  });
  
  const isValid = form.course && form.class && form.teacher && form.dayOfWeek >= 0 && form.dayOfWeek <= 6 && form.startTime && form.endTime && form.room.trim();
  
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md bg-[var(--surface)] rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.6)] border border-[rgba(112,225,204,0.08)] max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-[rgba(91,125,144,0.3)] sticky top-0 bg-[var(--surface)] z-10">
          <div>
            <h2 className="text-base font-bold text-[var(--foreground)] flex items-center gap-2">
              <CalendarDays size={16} className="text-[var(--primary)]" /> Add Timetable Slot
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">Fill in slot details below</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg bg-[var(--surface-secondary)] text-[var(--muted)] hover:text-[var(--foreground)] transition-colors">
            <X size={16} />
          </button>
        </div>
        {/* Body */}
        <div className="px-6 py-5 flex flex-col gap-4">
          <div>
            <label className={labelCls}>Course</label>
            <select className={inputCls} value={form.course} onChange={e => setForm(f => ({ ...f, course: e.target.value }))}>
              <option value="">— Select Course —</option>
              {courses.map(c => <option key={c._id} value={c._id}>{c.name} ({c.code})</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Class</label>
            <select className={inputCls} value={form.class} onChange={e => setForm(f => ({ ...f, class: e.target.value }))}>
              <option value="">— Select Class —</option>
              {classes.map(c => {
                const baseName = c.name || c.className;
                const displayName = baseName && c.section ? `${baseName} (${c.section})` : (baseName || c.section || c._id);
                return <option key={c._id} value={c._id}>{displayName}</option>;
              })}
            </select>
          </div>
          <div>
            <label className={labelCls}>Teacher</label>
            <select className={inputCls} value={form.teacher} onChange={e => setForm(f => ({ ...f, teacher: e.target.value }))}>
              <option value="">— Select Teacher —</option>
              {teachers.map(t => <option key={t._id} value={t._id}>{t.name || `${t.firstName || ''} ${t.lastName || ''}`.trim() || t.email || 'Unknown Teacher'}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Day of Week</label>
            <select className={inputCls} value={form.dayOfWeek} onChange={e => setForm(f => ({ ...f, dayOfWeek: parseInt(e.target.value) }))}>
              {DAYS.map((d, i) => <option key={i} value={i}>{d}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Start Time</label>
              <input type="time" className={inputCls} value={form.startTime}
                onChange={e => setForm(f => ({ ...f, startTime: e.target.value }))}
                style={{ colorScheme: 'dark' }} />
            </div>
            <div>
              <label className={labelCls}>End Time</label>
              <input type="time" className={inputCls} value={form.endTime}
                onChange={e => setForm(f => ({ ...f, endTime: e.target.value }))}
                style={{ colorScheme: 'dark' }} />
            </div>
          </div>
          <div>
            <label className={labelCls}>Room</label>
            <input className={inputCls} placeholder="e.g. Lab 3, Room 201" value={form.room}
              onChange={e => setForm(f => ({ ...f, room: e.target.value }))} />
          </div>
        </div>
        {/* Footer */}
        <div className="px-6 pb-6 flex gap-3 sticky bottom-0 bg-[var(--surface)] pt-4 border-t border-[rgba(91,125,144,0.3)]">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-[var(--muted)] border border-[rgba(91,125,144,0.4)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] transition-all">Cancel</button>
          <button onClick={() => onSave(form)} disabled={!isValid || isSaving}
            className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-[var(--primary)] to-[#279d98] hover:-translate-y-px hover:shadow-[0_8px_24px_rgba(39,157,152,0.35)] transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-none">
            {isSaving ? 'Saving…' : 'Add Slot'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Generate Lectures Modal ───────────────────────────────────────── */
function GenerateModal({ onClose, onConfirm, isLoading }: { onClose: () => void; onConfirm: () => void; isLoading: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-[var(--surface)] rounded-2xl p-6 border border-[rgba(255,209,102,0.18)] shadow-[0_24px_80px_rgba(0,0,0,0.6)]">
        <div className="w-12 h-12 rounded-full bg-[rgba(255,209,102,0.12)] flex items-center justify-center mx-auto mb-4">
          <AlertTriangle size={22} className="text-[#ffd166]" />
        </div>
        <h3 className="text-base font-bold text-[var(--foreground)] text-center">Generate Lectures?</h3>
        <p className="text-sm text-[var(--muted)] text-center mt-2 mb-6 leading-relaxed">
          This will create <span className="text-[var(--foreground)] font-semibold">lecture records</span> for all timetable slots across the entire semester. Existing records won&apos;t be duplicated, but this action may take a moment.
        </p>
        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-[var(--muted)] border border-[rgba(91,125,144,0.4)] hover:bg-[var(--surface-secondary)] transition-all">Cancel</button>
          <button onClick={onConfirm} disabled={isLoading}
            className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-[var(--surface)] bg-gradient-to-r from-[var(--success)] to-[#00bea3] hover:-translate-y-px hover:shadow-[0_8px_24px_rgba(104,250,221,0.3)] transition-all disabled:opacity-50">
            {isLoading ? 'Generating…' : '✓ Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── List View ─────────────────────────────────────────────────────── */
function ListView({ slots, onDelete, isDeleting }: { slots: TimetableSlot[]; onDelete: (id: string) => void; isDeleting: boolean }) {
  const grouped = useMemo(() => {
    const map: Record<string, TimetableSlot[]> = {};
    DAYS.forEach(d => { map[d] = []; });
    slots.forEach(s => { 
      const dayName = DAYS[s.dayOfWeek];
      if (dayName && map[dayName]) map[dayName].push(s); 
    });
    return map;
  }, [slots]);

  const activeDays = DAYS.filter(d => grouped[d].length > 0);

  if (activeDays.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <div className="text-5xl">📅</div>
        <p className="text-[var(--foreground)] font-semibold text-base">No slots added yet</p>
        <p className="text-[var(--muted)] text-sm">Add your first timetable slot using the button above.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {activeDays.map(day => {
        const dc = DAY_COLORS[day];
        const daySlots = [...grouped[day]].sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
        return (
          <div key={day} className="rounded-xl overflow-hidden border border-[rgba(91,125,144,0.15)]">
            {/* Day header */}
            <div className="px-5 py-3 flex items-center gap-2.5" style={{ background: dc.bg, borderBottom: `1px solid ${dc.border}` }}>
              <div className="w-2 h-2 rounded-full" style={{ background: dc.text, boxShadow: `0 0 6px ${dc.text}` }} />
              <span className="text-sm font-bold tracking-wide" style={{ color: dc.text }}>{day}</span>
              <span className="ml-auto text-xs font-medium text-[var(--muted)] bg-[rgba(0,0,0,0.2)] px-2 py-0.5 rounded-full">
                {daySlots.length} slot{daySlots.length !== 1 ? 's' : ''}
              </span>
            </div>
            {/* Rows */}
            <div className="bg-[var(--surface)]">
              {daySlots.map((slot, idx) => (
                <div key={slot._id}
                  className={`flex flex-wrap items-center gap-4 px-5 py-3.5 hover:bg-[var(--surface-secondary)] transition-colors group ${idx !== daySlots.length - 1 ? 'border-b border-[rgba(91,125,144,0.12)]' : ''}`}>
                  {/* Time */}
                  <div className="flex items-center gap-1.5 shrink-0 w-32">
                    <Clock size={13} className="text-[var(--muted)]" />
                    <span className="text-xs font-mono text-[#cac4d3]">{slot.startTime} – {slot.endTime}</span>
                  </div>
                  {/* Course */}
                  <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                    <BookOpen size={13} className="text-[var(--muted)] shrink-0" />
                    <span className="text-sm font-medium text-[var(--foreground)] truncate">{courseName(slot)}</span>
                    {courseCode(slot) && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0" style={{ background: dc.bg, color: dc.text, border: `1px solid ${dc.border}` }}>
                        {courseCode(slot)}
                      </span>
                    )}
                  </div>
                  {/* Class */}
                  <div className="flex items-center gap-1.5 text-sm text-[var(--muted)] w-32 truncate shrink-0">
                    <Users size={12} /> {classNameStr(slot)}
                  </div>
                  {/* Teacher */}
                  <div className="flex items-center gap-1.5 text-sm text-[var(--muted)] w-40 truncate shrink-0">
                    <User size={12} /> {teacherName(slot)}
                  </div>
                  {/* Room badge */}
                  <div className="flex items-center gap-1 bg-[var(--surface)] border border-[rgba(91,125,144,0.3)] px-2.5 py-1 rounded-full shrink-0">
                    <MapPin size={11} className="text-[var(--muted)]" />
                    <span className="text-[11px] font-medium text-[#cac4d3]">{slot.room || '—'}</span>
                  </div>
                  {/* Delete */}
                  <button onClick={() => onDelete(slot._id)} disabled={isDeleting}
                    className="w-8 h-8 flex items-center justify-center rounded-lg bg-[rgba(255,113,108,0.08)] text-[#ff716c] hover:bg-[rgba(255,113,108,0.18)] hover:scale-105 transition-all shrink-0 opacity-0 group-hover:opacity-100">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ─── Weekly Grid View ──────────────────────────────────────────────── */
function WeeklyGrid({ slots }: { slots: TimetableSlot[] }) {
  const courseColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    let idx = 0;
    slots.forEach(s => {
      const id = typeof s.course === 'object' ? s.course?._id ?? '' : s.course ?? '';
      if (id && !map[id]) { map[id] = COURSE_COLORS[idx % COURSE_COLORS.length]; idx++; }
    });
    return map;
  }, [slots]);

  return (
    <div className="bg-[var(--surface)] rounded-xl border border-[rgba(91,125,144,0.15)] overflow-x-auto">
      <div className="min-w-[1000px]">
        {/* Header row */}
        <div className="grid border-b border-[rgba(91,125,144,0.2)]" style={{ gridTemplateColumns: '64px repeat(7, 1fr)' }}>
          <div className="py-3" />
          {DAY_SHORT.map((d, i) => (
            <div key={d} className="py-3 text-center text-[11px] font-bold tracking-widest uppercase" style={{ color: DAY_COLORS[DAYS[i]].text }}>
              {d}
            </div>
          ))}
        </div>
        {/* Hour rows */}
        {HOURS.map(hour => {
          const label = hour < 12 ? `${hour} AM` : hour === 12 ? '12 PM' : `${hour - 12} PM`;
          return (
            <div key={hour} className="grid border-b border-[rgba(91,125,144,0.08)]" style={{ gridTemplateColumns: '64px repeat(7, 1fr)', minHeight: 64 }}>
              <div className="flex items-start justify-end pr-3 pt-1.5">
                <span className="text-[10px] font-mono text-[var(--muted)]">{label}</span>
              </div>
              {DAYS.map((day, i) => {
                const daySlots = slots.filter(s => {
                  const sh = parseInt(s.startTime?.split(':')[0] ?? '0');
                  return s.dayOfWeek === i && sh === hour;
                });
                return (
                  <div key={day} className="border-l border-[rgba(91,125,144,0.08)] p-1 flex flex-col gap-1">
                    {daySlots.map(slot => {
                      const id = typeof slot.course === 'object' ? slot.course?._id ?? '' : slot.course ?? '';
                      const color = courseColorMap[id] ?? '#70e1cc';
                      return (
                        <div key={slot._id} className="rounded-md px-2 py-1.5 text-[10px] leading-tight flex flex-col gap-0.5"
                          style={{ background: `${color}1a`, border: `1px solid ${color}35`, color }}>
                          <div className="font-semibold truncate">{courseName(slot)}</div>
                          <div className="opacity-80 truncate text-[9px]">{classNameStr(slot)} • {teacherName(slot)}</div>
                          <div className="opacity-70 mt-auto">{slot.startTime}–{slot.endTime}</div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ─── Main Page ─────────────────────────────────────────────────────── */
export default function TimetablePage() {
  const { data: semestersData } = useSemesters();
  const semesterList = useMemo(() => {
    if (!semestersData) return [];
    return semestersData;
  }, [semestersData]);

  // Fetch all courses
  const { data: coursesData } = useQuery({
    queryKey: ['courses'],
    queryFn: api.getAllCourses,
  });
  const courseList: { _id: string; name: string; code: string }[] = useMemo(() => {
    if (!coursesData) return [];
    return Array.isArray(coursesData) ? coursesData : (coursesData).data ?? [];
  }, [coursesData]);

  // Fetch all classes
  const { data: classesData } = useQuery({
    queryKey: ['classes'],
    queryFn: api.getClasses,
  });
  const classList = useMemo(() => {
    if (!classesData) return [];
    return Array.isArray(classesData) ? classesData : (classesData).data ?? [];
  }, [classesData]);

  // Fetch all teachers
  const { data: teachersData } = useQuery({
    queryKey: ['teachers'],
    queryFn: api.getTeachers,
  });
  const teacherList = useMemo(() => {
    if (!teachersData) return [];
    return Array.isArray(teachersData) ? teachersData : (teachersData).data ?? [];
  }, [teachersData]);

  const [selectedSemesterId, setSelectedSemesterId] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showGenerateModal, setShowGenerateModal] = useState(false);

  const activeSemesterId = selectedSemesterId || semesterList[0]?._id || '';
  const { data: slotsData, isPending } = useTimetableSlots(activeSemesterId);
  const { mutate: createSlot, isPending: isCreating } = useCreateSlot();
  const { mutate: deleteSlot, isPending: isDeleting } = useDeleteSlot();
  const { mutate: generateLectures, isPending: isGenerating } = useGenerateLectures();

  console.log(slotsData, "slotsData")



  const slots: TimetableSlot[] = useMemo(() => {
    if (!slotsData) return [];
    if (Array.isArray(slotsData)) return slotsData;
    // API returns { success: true, data: [...] }
    const inner = (slotsData).data;
    return Array.isArray(inner) ? inner : [];
  }, [slotsData]);

  const handleAddSlot = (data: CreateSlotPayload) => {
    createSlot({ ...data, semester: activeSemesterId }, { onSuccess: () => setShowAddModal(false) });
  };

  const handleDelete = (id: string) => deleteSlot(id);

  const handleGenerate = () => {
    generateLectures(activeSemesterId, { onSuccess: () => setShowGenerateModal(false) });
  };

  /* empty – no semester yet */
  if (!activeSemesterId) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="text-6xl">📅</div>
        <p className="text-[var(--foreground)] font-semibold text-lg">No semester selected</p>
        <p className="text-[var(--muted)] text-sm">Please select a semester to view the timetable.</p>
      </div>
    );
  }

  return (
    <div>
      {/* ── Header ──────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-[28px] font-bold text-[var(--foreground)] tracking-tight">Timetable</h1>
          <p className="text-sm text-[var(--muted)] mt-1">Manage timetable slots by semester</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-[var(--primary)] to-[#279d98] hover:-translate-y-px hover:shadow-[0_8px_24px_rgba(39,157,152,0.35)] transition-all">
            <Plus size={15} /> Add Slot
          </button>
          <button
            onClick={() => setShowGenerateModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-[var(--surface)] bg-gradient-to-r from-[var(--success)] to-[#00bea3] hover:-translate-y-px hover:shadow-[0_8px_24px_rgba(104,250,221,0.3)] transition-all">
            <Sparkles size={15} /> Generate Lectures
          </button>
        </div>
      </div>

      {/* ── Controls ────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-5">
        {/* Semester dropdown */}
        <div className="relative">
          <CalendarDays size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none" />
          <select
            value={activeSemesterId}
            onChange={e => setSelectedSemesterId(e.target.value)}
            className="bg-[var(--surface)] border border-transparent rounded-lg pl-9 pr-8 py-2.5 text-sm text-[var(--foreground)] focus:outline-none focus:bg-[var(--surface-secondary)] focus:border-[rgba(112,225,204,0.25)] transition-all appearance-none cursor-pointer">
            {semesterList.map((s) => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </select>
        </div>

        {/* View toggle */}
        <div className="flex items-center bg-[var(--surface)] rounded-lg p-1 border border-[rgba(91,125,144,0.25)]">
          {(['list', 'grid'] as const).map(mode => (
            <button key={mode} onClick={() => setViewMode(mode)}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all ${viewMode === mode
                ? 'bg-gradient-to-r from-[rgba(112,225,204,0.18)] to-[rgba(39,157,152,0.12)] text-[var(--primary)] shadow-[inset_0_0_0_1px_rgba(112,225,204,0.2)]'
                : 'text-[var(--muted)] hover:text-[var(--foreground)]'}`}>
              {mode === 'list' ? <List size={13} /> : <Grid3X3 size={13} />}
              {mode === 'list' ? 'List View' : 'Weekly Grid'}
            </button>
          ))}
        </div>
      </div>

      {/* ── Content ─────────────────────────────────────────────────── */}
      {isPending ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--primary)]" />
          <span className="ml-3 text-[var(--muted)] text-sm">Loading timetable…</span>
        </div>
      ) : viewMode === 'list' ? (
        <ListView slots={slots} onDelete={handleDelete} isDeleting={isDeleting} />
      ) : (
        <WeeklyGrid slots={slots} />
      )}

      {/* ── Modals ──────────────────────────────────────────────────── */}
      {showAddModal && (
        <AddSlotModal
          semesterId={activeSemesterId}
          courses={courseList}
          classes={classList}
          teachers={teacherList}
          onClose={() => setShowAddModal(false)}
          onSave={handleAddSlot}
          isSaving={isCreating}
        />
      )}
      {showGenerateModal && (
        <GenerateModal
          onClose={() => setShowGenerateModal(false)}
          onConfirm={handleGenerate}
          isLoading={isGenerating}
        />
      )}
    </div>
  );
}
