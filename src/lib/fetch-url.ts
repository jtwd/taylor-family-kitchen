import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const MAX_BYTES = 2_000_000;

export class FetchError extends Error {}

function privateAddress(address: string): boolean {
  const ip = address.toLowerCase();
  if (ip === "::1" || ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe80")) return true;
  const match = ip.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return false;
  const a = Number(match[1]);
  const b = Number(match[2]);
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new FetchError("That doesn't look like a web address.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new FetchError("Only http and https links can be imported.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new FetchError("That address isn't allowed.");
  }
  if (isIP(host) && privateAddress(host)) throw new FetchError("That address isn't allowed.");
  if (!isIP(host)) {
    const records = await lookup(host, { all: true });
    if (records.some((record) => privateAddress(record.address))) {
      throw new FetchError("That address isn't allowed.");
    }
  }
  return url;
}

export async function fetchPublic(raw: string, accept: string): Promise<{ body: Buffer; contentType: string }> {
  const url = await assertPublicUrl(raw);
  const response = await fetch(url, {
    redirect: "follow",
    headers: {
      accept,
      "user-agent": "TaylorMeals/1.0 (family recipe import)",
    },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new FetchError(`The page returned ${response.status}.`);
  await assertPublicUrl(response.url);
  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES) throw new FetchError("That file is too large.");
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength > MAX_BYTES) throw new FetchError("That file is too large.");
  return {
    body: buffer,
    contentType: (response.headers.get("content-type") ?? "").split(";")[0].trim(),
  };
}
