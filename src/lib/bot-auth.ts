import { createHash, timingSafeEqual } from "node:crypto";
import { HttpError } from "@/lib/access";

export function assertChef(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const expected = process.env.CHEF_API_KEY ?? "";
  if (!token || !expected) throw new HttpError(401, "Chef needs a valid API key.");
  const a = createHash("sha256").update(token).digest();
  const b = createHash("sha256").update(expected).digest();
  if (!timingSafeEqual(a, b)) throw new HttpError(401, "Chef needs a valid API key.");
}
