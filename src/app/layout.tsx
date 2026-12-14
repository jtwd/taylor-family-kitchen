import type { Metadata } from "next";
import { Fraunces, Outfit } from "next/font/google";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { BottomNav } from "@/components/nav";
import "./globals.css";

const display = Fraunces({ subsets: ["latin"], variable: "--font-display" });
const sans = Outfit({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: { default: "Taylor meals", template: "%s · Taylor meals" },
  description: "Weekly meals and the family recipe library for James, Carla and Edward.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  const role = (session?.user as { role?: string } | undefined)?.role ?? "child";
  return (
    <html lang="en-GB">
      <body className={`${display.variable} ${sans.variable}`}>
        {session ? (
          <>
            <div className="shell">
              <header className="nav">
                <a className="brand" href="/">
                  Taylor meals
                </a>
                <span className="who">{session.user.name}</span>
                <nav className="top-links" aria-label="Sections">
                  <a className="tab" href="/">Plan</a>
                  <a className="tab" href="/recipes">Recipes</a>
                  {role !== "child" ? <a className="tab" href="/recipes/new">Add</a> : null}
                  {role !== "child" ? <a className="tab" href="/queue">Queue</a> : null}
                  {role === "owner" ? <a className="tab" href="/family">Family</a> : null}
                </nav>
              </header>
              {children}
            </div>
            <BottomNav role={role} />
          </>
        ) : (
          children
        )}
      </body>
    </html>
  );
}
