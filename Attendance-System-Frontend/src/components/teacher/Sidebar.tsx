'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, Users, QrCode, BarChart3,
  BookOpen, Settings, ScanFace, LogOut,
} from 'lucide-react';
import type { ActivePage } from '@/components/teacher/types';

const navItems = [
  { id: 'dashboard' as ActivePage, label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
  { id: 'courses'   as ActivePage, label: 'My Courses', icon: <BookOpen size={18} /> },
  { id: 'students'  as ActivePage, label: 'Students', icon: <Users size={18} /> },
  { id: 'qr-generator' as ActivePage, label: 'QR Generator', icon: <QrCode size={18} /> },
  { id: 'reports' as ActivePage, label: 'Reports', icon: <BarChart3 size={18} /> },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-full shrink-0 flex flex-col bg-[var(--surface)] px-4 py-4 border-b md:w-[240px] md:sticky md:top-0 md:h-screen md:overflow-y-auto md:py-6 border-r border-[rgba(112,225,204,0.06)]">
      {/* Logo */}
      <div className="flex items-center gap-3 px-3 pb-7">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-gradient-to-br from-[var(--primary)] to-[#279d98]">
          <ScanFace size={20} color="#fff" />
        </div>
        <span className="text-xl font-bold bg-gradient-to-r from-[var(--primary)] to-[var(--success)] bg-clip-text text-transparent tracking-tight">
          AttendAI
        </span>
      </div>

      {/* Nav */}
      <nav className="flex flex-col gap-1 flex-1">
        <span className="text-[10px] font-semibold tracking-widest uppercase text-[var(--muted)] px-3 py-2">Menu</span>

        {navItems.map((item) => {
          const href = item.id === 'dashboard' ? '/teacher' : `/teacher/${item.id}`;
          const isActive = item.id === 'dashboard' ? pathname === '/teacher' : pathname.startsWith(href);

          return (
            <Link
              key={item.id}
              href={href}
              className={`flex items-center gap-3 px-[14px] py-[11px] rounded-[10px] text-sm font-medium w-full text-left transition-all duration-150 cursor-pointer border-none
                ${isActive
                  ? 'bg-gradient-to-r from-[rgba(112,225,204,0.18)] to-[rgba(39,157,152,0.12)] text-[var(--primary)] shadow-[inset_0_0_0_1px_rgba(112,225,204,0.12)]'
                  : 'text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--foreground)]'
                }`}
            >
              <span className="w-5 h-5 shrink-0">{item.icon}</span>
              {item.label}
            </Link>
          );
        })}

        <span className="text-[10px] font-semibold tracking-widest uppercase text-[var(--muted)] px-3 pt-6 pb-2">System</span>
        <Link href="/profile"  className="flex items-center gap-3 px-[14px] py-[11px] rounded-[10px] text-sm font-medium text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--foreground)] transition-all w-full text-left">
          <Settings size={18} /> Profile
        </Link>
        
        <button className="flex items-center gap-3 px-[14px] py-[11px] rounded-[10px] text-sm font-medium text-[#ff716c] hover:bg-[rgba(255,113,108,0.08)] transition-all w-full text-left">
          <LogOut size={18} /> Logout
        </button>
      </nav>

      {/* Profile */}
      <div className="border-t border-[rgba(91,125,144,0.4)] pt-4 mt-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#279d98] to-[#56ebcf] flex items-center justify-center text-sm font-bold text-white shrink-0 border-2 border-[rgba(112,225,204,0.3)]">
          SJ
        </div>
        <div>
          <div className="text-[13px] font-semibold text-[var(--foreground)]">Dr. Sarah Johnson</div>
          <div className="text-[11px] text-[var(--muted)]">Professor · CS Dept.</div>
        </div>
      </div>
    </aside>
  );
}
