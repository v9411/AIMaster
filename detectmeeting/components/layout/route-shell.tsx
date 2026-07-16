"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { AppShell } from "@/components/layout/app-shell";

const faceRoutes = ["/recognize"] as const;

function isFaceRoute(pathname: string): boolean {
  return faceRoutes.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

export function RouteShell({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();

  if (isFaceRoute(pathname)) {
    return (
      <div className="face-app-shell">
        <AppShell>{children}</AppShell>
      </div>
    );
  }

  return <DashboardShell>{children}</DashboardShell>;
}
