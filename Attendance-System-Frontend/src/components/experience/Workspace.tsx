"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell, BookOpen, Calendar, CalendarDays, ChartNoAxesCombined, ChevronDown,
  ChevronRight, Clock, GraduationCap, LayoutDashboard, Menu, PanelLeftClose,
  PanelLeftOpen, QrCode, ScanFace, Settings, ShieldCheck, Users, X,
} from "lucide-react";
import Logout from "@/features/auth/components/Logout";

const navigation = {
  manager: [
    ["Overview", "/manager", LayoutDashboard],
    ["Classes", "/manager/classes", GraduationCap],
    ["Courses", "/manager/courses", BookOpen],
    ["Subjects", "/manager/subjects", BookOpen],
    ["Leave requests", "/manager/leaves", CalendarDays],
    ["People", "/manager/user", Users],
    ["Enrollments", "/manager/enrollments", Users],
    ["Semester", "/manager/semester", Calendar],
    ["Timetable", "/manager/timetable", Clock],
    ["Lectures", "/manager/lectures", CalendarDays],
    ["Holidays", "/manager/holidays", Calendar],
    ["Reports", "/manager/reports", ChartNoAxesCombined],
  ],
  teacher: [
    ["Overview", "/teacher", LayoutDashboard],
    ["My courses", "/teacher/courses", BookOpen],
    ["Leave requests", "/teacher/leaves", CalendarDays],
    ["Students", "/teacher/students", Users],
    ["Attendance sessions", "/teacher/qr-generator", QrCode],
    ["Lectures & requests", "/teacher/lectures", CalendarDays],
    ["Reports", "/teacher/reports", ChartNoAxesCombined],
  ],
  student: [
    ["My attendance", "/", LayoutDashboard],
    ["Smart attendance", "/attendance", ScanFace],
    ["Leave requests", "/leaves", CalendarDays],
    ["Check in", "/#check-in", ScanFace],
    ["Attendance history", "/#history", ChartNoAxesCombined],
  ],
} as const;

const profilePath = "/profile";

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}

function getHash() {
  return window.location.hash;
}

const emptyHash = () => "";

export default function Workspace({
  user,
  children,
}: {
  user: { firstName: string; role: keyof typeof navigation };
  children: React.ReactNode;
}) {
  const path = usePathname();
  const hash = useSyncExternalStore(subscribeToHash, getHash, emptyHash);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileRoute, setMobileRoute] = useState<string | null>(null);
  const [panel, setPanel] = useState<"profile" | "notifications" | null>(null);
  const mobileMenu = useRef<HTMLButtonElement>(null);
  const mobileClose = useRef<HTMLButtonElement>(null);

  const location = path + hash;
  const mobile = mobileRoute === location;
  const links = navigation[user.role];
  const home = links[0][1];
  const isProfile = path === profilePath;
  const isRoster = path.startsWith("/manager/attendance/") || path.startsWith("/teacher/attendance/");
  const activeHref = links.find(([, href]) => href === location)?.[1] ??
    links.find(([, href]) => href !== home && path.startsWith(href + "/"))?.[1] ??
    (isRoster ? user.role === "manager" ? "/manager/lectures" : "/teacher/qr-generator" : path);
  const title = isProfile ? "Profile & security" : isRoster ? "Attendance roster" :
    links.find(([, href]) => href === activeHref)?.[0];

  useEffect(() => {
    if (mobile) mobileClose.current?.focus();
  }, [mobile]);

  function closeMobile() {
    setMobileRoute(null);
    mobileMenu.current?.focus();
  }

  function closeNavigation() {
    if (mobile) closeMobile();
    setPanel(null);
  }

  function navigateHome(event: { preventDefault: () => void }) {
    closeNavigation();
    if (path === home && window.location.hash) {
      event.preventDefault();
      window.history.pushState(null, "", home);
      window.dispatchEvent(new Event("hashchange"));
      window.scrollTo(0, 0);
    }
  }

  return (
    <div className={`workspace ${collapsed ? "is-collapsed" : ""}`}>
      <a className="skip-link" href="#workspace-content">Skip to content</a>
      {mobile && <button className="nav-scrim" aria-label="Close navigation" tabIndex={-1} onClick={closeMobile} />}
      <aside
        id="workspace-sidebar"
        className={`workspace-sidebar ${mobile ? "is-open" : ""}`}
        onKeyDown={(event) => {
          if (mobile && event.key === "Escape") closeMobile();
        }}
      >
        <Link className="brand" href={home} aria-label="AttendAI dashboard" onNavigate={navigateHome}>
          <span className="brand-mark"><ScanFace size={23} /></span>
          <span className="nav-label">AttendAI<small>CAMPUS WORKSPACE</small></span>
        </Link>
        <button ref={mobileClose} className="mobile-close icon-button" onClick={closeMobile} aria-label="Close navigation">
          <X size={20} />
        </button>
        <p className="nav-heading nav-label">YOUR WORKSPACE</p>
        <nav aria-label="Main navigation">
          {links.map(([label, href, Icon]) => {
            const active = href === activeHref;
            const fragment = href.startsWith("/#");
            const props = {
              "aria-label": label,
              "aria-current": active ? fragment ? "location" as const : "page" as const : undefined,
              className: `nav-item ${active ? "active" : ""}`,
              title: collapsed ? label : undefined,
            };
            const content = <><Icon size={19} /><span className="nav-label">{label}</span></>;
            return fragment && path === "/" ? (
              <a key={href} href={href.slice(1)} {...props} onClick={closeNavigation}>{content}</a>
            ) : (
              <Link key={href} href={href} {...props} onNavigate={href === home ? navigateHome : closeNavigation}>
                {content}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="workspace-badge nav-label">
            <ShieldCheck size={21} /><p>Your campus. Connected.<small>One place for every class.</small></p>
          </div>
          <Link
            href={profilePath}
            className={`nav-item ${isProfile ? "active" : ""}`}
            title="Profile & security"
            aria-label="Profile & security"
            aria-current={isProfile ? "page" : undefined}
            onNavigate={closeNavigation}
          >
            <Settings size={19} /><span className="nav-label">Profile & security</span>
          </Link>
          <div className="nav-label"><Logout /></div>
          <button
            className="nav-item collapse-control"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((value) => !value)}
          >
            {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
            <span className="nav-label">Collapse sidebar</span>
          </button>
        </div>
      </aside>
      <div className="workspace-body">
        <header className="workspace-topbar">
          <div className="breadcrumbs">
            <button
              ref={mobileMenu}
              className="mobile-menu icon-button"
              aria-label="Open navigation"
              aria-expanded={mobile}
              aria-controls="workspace-sidebar"
              onClick={() => { setPanel(null); setMobileRoute(location); }}
            >
              <Menu size={21} />
            </button>
            <Link className="role-label" href={home} onNavigate={navigateHome}>{user.role}</Link>
            {title && <><ChevronRight size={14} /><span>{title}</span></>}
          </div>
          <div className="topbar-actions">
            <div className="popover-anchor">
              <button className="icon-button" aria-label="Open notifications" aria-expanded={panel === "notifications"} onClick={() => setPanel(panel === "notifications" ? null : "notifications")}>
                <Bell size={19} />
              </button>
              {panel === "notifications" && (
                <div className="workspace-popover">
                  <h3>Campus updates</h3>
                  <p>{user.role === "manager" ? "Review pending lecture requests in your lectures workspace." :
                    user.role === "teacher" ? "Your lecture schedule and request status are available in Lectures & requests." :
                      "Check your course history for the latest recorded attendance."}</p>
                  {user.role === "student" && path === "/" ? (
                    <a href="#history" onClick={closeNavigation}>Open workspace</a>
                  ) : (
                    <Link onNavigate={closeNavigation} href={user.role === "student" ? "/#history" : `${home}/lectures`}>Open workspace</Link>
                  )}
                  <button className="icon-button" onClick={() => setPanel(null)} aria-label="Close notifications"><X size={16} /></button>
                </div>
              )}
            </div>
            <div className="popover-anchor">
              <button className="profile-trigger" aria-label="Account menu" aria-expanded={panel === "profile"} onClick={() => setPanel(panel === "profile" ? null : "profile")}>
                <span className="avatar">{user.firstName.slice(0, 2).toUpperCase()}</span>
                <span className="profile-name">{user.firstName}</span><ChevronDown size={14} />
              </button>
              {panel === "profile" && (
                <div className="workspace-popover">
                  <p>Signed in as <strong>{user.firstName}</strong></p>
                  <Link onNavigate={closeNavigation} href={profilePath}>Profile & security</Link>
                  <Logout />
                  <button className="icon-button" onClick={() => setPanel(null)} aria-label="Close profile menu"><X size={16} /></button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main id="workspace-content" className="workspace-content" tabIndex={-1}>
          <div key={path} className="page-arrival">{children}</div>
          <footer className="workspace-footer"><span>AttendAI / Campus intelligence</span><span>Made for meaningful presence</span></footer>
        </main>
      </div>
    </div>
  );
}
