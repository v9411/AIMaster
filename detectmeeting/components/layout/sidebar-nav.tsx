"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  { href: "/", title: "Dashboard", description: "프로젝트 진입점과 두 작업 화면 요약" },
  { href: "/recognize", title: "인물 판별", description: "단일 이미지 업로드와 얼굴별 결과 확인" },
];

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <aside className="sidebar">
      <div className="sidebar__brand">
        <p className="sidebar__eyebrow">face-person-checker</p>
        <h1 className="sidebar__title">Local Dashboard</h1>
        <p className="sidebar__desc">
          Next.js App Router, local JSON repository, file storage separation
        </p>
      </div>

      <nav className="nav-list" aria-label="Primary">
        {navItems.map((item) => {
          const isActive = item.href === "/" ? pathname === item.href : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`nav-item${isActive ? " nav-item--active" : ""}`}
            >
              <span className="nav-item__title">{item.title}</span>
              <span className="nav-item__desc">{item.description}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
