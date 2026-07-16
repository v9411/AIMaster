"use client";

import { useState } from "react";
import type { ComponentType, ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  ChevronDownIcon,
  ChatIcon,
  DocumentIcon,
  GearIcon,
  LockIcon,
  PersonIcon
} from "@/components/shared/icons";

type NavigationItem = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
};

const navigation: readonly NavigationItem[] = [
  { href: "/", label: "대시보드", icon: ChatIcon },
  { href: "/meetings", label: "회의", icon: DocumentIcon },
  { href: "/minutes", label: "회의록 파싱", icon: DocumentIcon },
  { href: "/keywords", label: "키워드", icon: LockIcon },
  { href: "/persons", label: "인물 등록", icon: PersonIcon },
  { href: "/monitor", label: "인물 모니터링", icon: GearIcon }
] as const;

function NavItem({
  href,
  label,
  icon: Icon
}: Readonly<NavigationItem>) {
  const pathname = usePathname();
  const isActive =
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link className={`nav-item ${isActive ? "active" : ""}`} href={href}>
      <span className="nav-icon">
        <Icon className="nav-icon" />
      </span>
      <span>{label}</span>
    </Link>
  );
}

export function DashboardShell({
  children
}: Readonly<{
  children: ReactNode;
}>) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  return (
    <div className={`dashboard-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      <aside className="sidebar">
        <button
          type="button"
          className="sidebar-collapse-toggle"
          onClick={() => setSidebarCollapsed((current) => !current)}
          aria-label={sidebarCollapsed ? "메뉴 펼치기" : "메뉴 접기"}
          aria-pressed={sidebarCollapsed}
        >
          <ChevronDownIcon className="nav-icon" />
        </button>

        <div className="brand">
          <img
            className="brand-logo"
            src="/logo.jpg"
            alt="SK innovation"
          />
          <div className="brand-copy">
            <strong>국회 모니터링</strong>
          </div>
        </div>

        <nav className="nav" aria-label="주 메뉴">
          {navigation.map((item) => (
            <NavItem key={item.href} href={item.href} label={item.label} icon={item.icon} />
          ))}
        </nav>

        <div className="sidebar-footer">대시보드 구조와 톤을 공통화했습니다.</div>
      </aside>

      <div className="content-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button className="workspace-select" type="button" aria-label="워크스페이스 선택">
              <span>Meeting Monitor</span>
              <ChevronDownIcon className="nav-icon" />
            </button>
          </div>

          <div className="topbar-right">
            <div className="account-chip">
              <span className="account-avatar">MM</span>
              <span>ADMIN 님</span>
              <ChevronDownIcon className="nav-icon" />
            </div>
          </div>
        </header>

        <div className="workspace">
          <main className="main-panel">{children}</main>
        </div>
      </div>
    </div>
  );
}
