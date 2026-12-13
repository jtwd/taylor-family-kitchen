import { readdirSync, readFileSync } from "node:fs";
import { pg } from "../src/db";

async function main() {
  const dir = "src/db/sql";
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".sql")).sort()) {
    await pg.unsafe(readFileSync(`${dir}/${file}`, "utf8"));
    console.log(`applied ${file}`);
  }
  await pg.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
