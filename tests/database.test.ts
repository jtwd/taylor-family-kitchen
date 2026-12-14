import assert from "node:assert/strict";
import { test } from "node:test";
import postgres from "postgres";
import { postgresOptions } from "../src/lib/database-url";

test("transaction poolers send one query at a time and bound the wait for a reply", async () => {
  for (const endpoint of ["localhost:6543/kitchen", "localhost:5432/kitchen?pgbouncer=true"]) {
    const url = "postgres://" + endpoint;
    // Inspect the driver's effective settings without opening a socket.
    const client = postgres(url, postgresOptions(url));
    try {
      assert.equal(client.options.prepare, false);
      assert.equal(client.options.fetch_types, false);
      assert.equal(client.options.max_pipeline, 1);
      assert.ok(client.options.query_timeout > 0 && client.options.query_timeout < 60);
    } finally {
      await client.end();
    }
  }
});

test("direct database connections retain prepared statements and type discovery", () => {
  const direct = postgresOptions("postgres://localhost:5432/kitchen");
  assert.equal(direct.prepare, true);
  assert.equal(direct.fetch_types, true);
});
