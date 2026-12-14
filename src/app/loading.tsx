import { LoaderCircle } from "lucide-react";

export default function Loading() {
  return <div className="empty section" role="status"><LoaderCircle className="busy" aria-hidden="true" />Loading…</div>;
}
