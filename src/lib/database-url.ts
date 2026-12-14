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
    // Keep v3 parameter inference for dates, bytea and booleans.
    infer: true,
    prepare: !pooled,
    fetch_types: !pooled,
    // Supavisor can lose replies when concurrent reads share a socket.
    // Limit in-flight queries per connection, including across page requests.
    ...(pooled ? { max_pipeline: 1, query_timeout: 20 } : {}),
    idle_timeout: 20,
    connect_timeout: 15,
  };
}
