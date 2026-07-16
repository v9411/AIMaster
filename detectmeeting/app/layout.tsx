import type { ReactNode } from "react";
import type { Metadata } from "next";

import { RouteShell } from "@/components/layout/route-shell";

import "./globals.css";
import "./face-globals.css";

export const metadata: Metadata = {
  title: "Meeting Monitor Admin",
  description: "Meeting URL, keyword, and report management console"
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="ko">
      <body>
        <RouteShell>{children}</RouteShell>
      </body>
    </html>
  );
}
