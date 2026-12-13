import { NextResponse } from "next/server";
import { devSignInLink } from "@/lib/auth";

export async function GET(request: Request) {
  if (process.env.MAGIC_LINK_DEV_PREVIEW !== "true") {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  const email = new URL(request.url).searchParams.get("email") ?? "";
  const url = await devSignInLink(email);
  return NextResponse.json({ url });
}
