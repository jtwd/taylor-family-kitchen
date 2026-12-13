/**
 * Supabase's transaction pooler (port 6543, user `postgres.<project-ref>`)
 * assigns a different backend connection per transaction. Named prepared
 * statements and the driver's startup type query do not survive that.
 * The session pooler (port 5432) and a direct connection can keep them.
 * The app does not use a separate DIRECT_URL.
 */
export function usesTransactionPooler(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.port === "6543") return true;
    if (parsed.searchParams.get("pgbouncer") === "true") return true;
  } catch {
    if (url.includes(":6543") || url.includes("pgbouncer=true")) return true;
  }
  return false;
}

export function postgresOptions(url: string) {
  const pooled = usesTransactionPooler(url);
  return {
    max: process.env.VERCEL ? 1 : 8,
    prepare: !pooled,
    fetch_types: !pooled,
    idle_timeout: 20,
    connect_timeout: 15,
  };
}
