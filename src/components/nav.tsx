"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function BottomNav({ role }: { role: string }) {
  const path = usePathname();
  const items = [
    { href: "/", label: "Plan" },
    { href: "/recipes", label: "Recipes" },
  ];
  if (role !== "child") items.push({ href: "/recipes/new", label: "Add" }, { href: "/queue", label: "Queue" });
  if (role === "owner") items.push({ href: "/family", label: "Family" });
  return (
    <nav className="bottom-nav" aria-label="Sections">
      {items.map((item) => {
        const current = item.href === "/" ? path === "/" : path.startsWith(item.href);
        return (
          <Link key={item.href} href={item.href} aria-current={current ? "page" : undefined}>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
