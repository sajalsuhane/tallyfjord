import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { db } from "@/lib/db";
import { todayISO } from "@/lib/format";

export const dynamic = "force-dynamic";

// Copy committed pages, including any still in the WAL, into a standalone file.
export function GET() {
  const dir = mkdtempSync(join(tmpdir(), "tallyfjord-backup-"));
  const file = join(dir, "snapshot.db");
  try {
    db.prepare("VACUUM INTO ?").run(file);
    return new Response(new Uint8Array(readFileSync(file)), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="tallyfjord-${todayISO()}.db"`,
        "Cache-Control": "private, no-store",
      },
    });
  } finally {
    if (existsSync(file)) unlinkSync(file);
    rmdirSync(dir);
  }
}
