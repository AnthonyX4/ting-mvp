import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = { title: "Tīng · Mandarin word bank" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header>
          <Link href="/" className="brand"><span lang="zh-Hans">听</span> Tīng</Link>
          <nav aria-label="Main navigation">
            <Link href="/">Add Words</Link>
            <Link href="/bank">Word Bank</Link>
            <Link href="/practice">Practice</Link>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
