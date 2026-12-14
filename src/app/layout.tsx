import type { Metadata, Viewport } from "next";
import { Fraunces, Outfit } from "next/font/google";
import { headers } from "next/headers";
import { Navigation } from "@/components/nav";
import { auth } from "@/lib/auth";
import { isRole } from "@/lib/types";
import "./globals.css";

const display = Fraunces({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-display" });
const sans = Outfit({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: { default: "Taylor Family Kitchen", template: "%s · Taylor Family Kitchen" },
  description: "The family’s weekly menu, shopping list and collection of recipes.",
};
export const viewport: Viewport = { viewportFit: "cover", colorScheme: "light dark" };
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  const role = session?.user.role;
  return (
    <html lang="en-GB" className={`${display.variable} ${sans.variable}`}>
      <body>
        <a className="skip" href="#content">Skip to content</a>
        {session && <Navigation name={session.user.name} role={isRole(role) ? role : "child"} />}
        <main id="content" tabIndex={-1} className={session ? "page wrap" : undefined}>
          {children}
        </main>
      </body>
    </html>
  );
}
