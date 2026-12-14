import { BookOpen } from "lucide-react";
import { Link } from "@/components/link";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="empty section">
      <BookOpen aria-hidden="true" />
      <h1>Page not found</h1>
      <p>This page is unavailable. Check the link or return to the weekly menu.</p>
      <Link className="button" href="/">Weekly menu</Link>
    </div>
  );
}
