"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { handleBrandHomeClick } from "../lib/brand-home";

/* Landing brand/logo link. Plain <Link href="/"> changed /#free to /
   without scrolling to the hero (Dec 22, 2026 re-UAT defect); the
   shared handler in lib/brand-home.ts scrolls to the top when already
   on the landing page while preserving Back to the section. */
export default function BrandHomeLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={className}
      aria-label="InvestEasy home"
      onClick={(e) => handleBrandHomeClick(e, href)}
    >
      {children}
    </Link>
  );
}
