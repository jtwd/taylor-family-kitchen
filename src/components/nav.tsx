"use client";

import { BookOpen, CalendarDays, ChevronDown, ClipboardCheck, LogOut, Plus, UsersRound, Wheat } from "lucide-react";
import { Link } from "@/components/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { authClient } from "@/lib/auth-client";
import { can } from "@/lib/access";
import type { Role } from "@/lib/types";
import { Feedback } from "./ui";
import { useAction } from "./use-action";

export function Navigation({ role, name }: { role: Role; name: string }) {
  const path = usePathname();
  const add = path === "/recipes/new";
  const items = [
    { url: "/", label: "Weekly menu", short: "Menu", icon: CalendarDays, active: path === "/" || path.startsWith("/week/") },
    { url: "/recipes", label: "Recipes", icon: BookOpen, active: path.startsWith("/recipes") && !add },
    ...(can(role, "addRecipe")
      ? [{ url: "/recipes/new", label: "Add recipe", short: "Add", icon: Plus, active: add }]
      : []),
    ...(can(role, "decideRecipe")
      ? [{ url: "/queue", label: "Approvals", short: "Review", icon: ClipboardCheck, active: path === "/queue" }]
      : []),
    ...(can(role, "manageAllowlist")
      ? [{ url: "/family", label: "Family", icon: UsersRound, active: path === "/family" }]
      : []),
  ];

  return (
    <header className="site-header">
      <div className="wrap masthead">
        <Link href="/" className="brand">
          <Wheat aria-hidden="true" />
          <span>Taylor Family Kitchen</span>
        </Link>
        <nav className="sections" aria-label="Main">
          {items.map(({ url, label, short, icon: Icon, active }) => (
            <Link key={url} href={url} aria-current={active ? "page" : undefined}>
              <Icon aria-hidden="true" />
              {short ? <><span className="wide-label">{label}</span><span className="short-label">{short}</span></> : label}
            </Link>
          ))}
        </nav>
        <Account name={name} role={role} key={path} />
      </div>
    </header>
  );
}

function Account({ name, role }: { name: string; role: Role }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const action = useAction();
  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (ref.current && event.target instanceof Node && !ref.current.contains(event.target)) {
        ref.current.open = false;
      }
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  return (
    <details className="account" ref={ref}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}>
      <summary>
        <span className="initial" aria-hidden="true" data-initial={name.slice(0, 1).toUpperCase()} />
        <span className="sr-only">Account for </span>
        <span className="account-name">{name}</span>
        <ChevronDown aria-hidden="true" size={16} />
      </summary>
      <div className="account-content">
        <strong>{name}</strong>
        <p className="hint">{role === "owner" ? "Owner" : role === "adult" ? "Adult" : "Child"}</p>
        <button type="button" className="text-link" disabled={action.pending}
          onClick={() => action.run(async () => {
            const result = await authClient.signOut();
            if (result.error) throw new Error("Couldn’t sign out. Please try again.");
            window.location.assign("/sign-in");
          }, "", false)}>
          <LogOut aria-hidden="true" /> {action.pending ? "Signing out…" : "Sign out"}
        </button>
        <Feedback error={action.error} />
      </div>
    </details>
  );
}
