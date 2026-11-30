'use client';

import React from 'react';
import {
  LayoutDashboard, BookOpen, ScanFace,
  Settings, GraduationCap, ClipboardCheck
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Logout from '@/features/auth/components/Logout';

type User = {
  firstName: string;
  role: string;
};

const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} />, href: '/' },
  { id: 'attendance', label: 'Mark Attendance', icon: <ClipboardCheck size={18} />, href: '/' },
  { id: 'courses', label: 'My Courses', icon: <BookOpen size={18} />, href: '/' },
];

export default function StudentSidebar({ user }: { user: User }) {
  const pathname = usePathname();

  return (
    <aside className="w-full shrink-0 flex flex-col bg-[#101c27] px-4 py-4 border-b md:w-[240px] md:sticky md:top-0 md:h-screen md:overflow-y-auto md:py-6 border-r border-[rgba(112,225,204,0.06)]">
      {/* Logo */}
      <div className="flex items-center gap-3 px-3 pb-7">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-gradient-to-br from-[#70e1cc] to-[#279d98] shadow-[0_4px_20px_rgba(39,157,152,0.4)]">
          <ScanFace size={20} color="#fff" />
        </div>
        <span className="text-xl font-bold bg-gradient-to-r from-[#70e1cc] to-[#68fadd] bg-clip-text text-transparent tracking-tight">
          AttendAI
        </span>
      </div>

      {/* Nav */}
      <nav className="flex flex-col gap-1 flex-1">
        <span className="text-[10px] font-semibold tracking-widest uppercase text-[#a3b5c2] px-3 py-2">Menu</span>

        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.id}
              href={item.href}
              className={`flex items-center gap-3 px-[14px] py-[11px] rounded-[10px] text-sm font-medium w-full text-left transition-all duration-150 cursor-pointer border-none
                ${isActive
                  ? 'bg-gradient-to-r from-[rgba(112,225,204,0.18)] to-[rgba(39,157,152,0.12)] text-[#70e1cc] shadow-[inset_0_0_0_1px_rgba(112,225,204,0.12)]'
                  : 'text-[#a3b5c2] hover:bg-[#152431] hover:text-[#e9f2f5]'
                }`}
            >
              <span className="w-5 h-5 shrink-0">{item.icon}</span>
              {item.label}
            </Link>
          );
        })}

        <span className="text-[10px] font-semibold tracking-widest uppercase text-[#a3b5c2] px-3 pt-6 pb-2">System</span>
        <Link href="/profile"  className="flex items-center gap-3 px-[14px] py-[11px] rounded-[10px] text-sm font-medium text-[#a3b5c2] hover:bg-[#152431] hover:text-[#e9f2f5] transition-all w-full text-left">
          <Settings size={18} /> Profile
        </Link>

        <div>
          <Logout />
        </div>
      </nav>

      {/* Profile */}
      <div className="border-t border-[rgba(91,125,144,0.4)] pt-4 mt-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#279d98] to-[#56ebcf] flex items-center justify-center text-sm font-bold text-white shrink-0 border-2 border-[rgba(112,225,204,0.3)]">
          {user?.firstName?.substring(0, 2).toUpperCase() || 'ST'}
        </div>
        <div>
          <div className="text-[13px] font-semibold text-[#e9f2f5]">{user?.firstName}</div>
          <div className="text-[11px] text-[#a3b5c2] capitalize">{user?.role}</div>
        </div>
      </div>
    </aside>
  );
}
