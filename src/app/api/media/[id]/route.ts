import { NextResponse } from "next/server";
import { fail, num } from "@/lib/http";
import { readMedia, requireActor } from "@/lib/service";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireActor();
    const { id } = await context.params;
    const mediaId = num(id);
    if (mediaId == null) return NextResponse.json({ error: "Not found." }, { status: 404 });
    const file = await readMedia(mediaId);
    if (!file) return NextResponse.json({ error: "Not found." }, { status: 404 });
    return new NextResponse(new Uint8Array(file.bytes), {
      headers: {
        "content-type": file.mime,
        "cache-control": "private, max-age=86400",
      },
    });
  } catch (error) {
    return fail(error);
  }
}
