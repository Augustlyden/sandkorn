import { randomUUID } from "node:crypto";
import pg from "pg";
import { config } from "../config.js";
import type { LogEntry } from "./types.js";

const { Pool } = pg;

const pool = new Pool({ connectionString: config.databaseUrl, max: 3 });

pool.on("error", (err) => {
  console.error("Unexpected database error on an idle connection:", err);
});

let schemaReady: Promise<void> | null = null;

function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = pool
      .query(`
        CREATE TABLE IF NOT EXISTS log_entries (
          seq            BIGSERIAL PRIMARY KEY,
          id             TEXT NOT NULL UNIQUE,
          run_id         TEXT NOT NULL,
          logged_at      TIMESTAMPTZ NOT NULL,
          source         TEXT NOT NULL,
          action         TEXT NOT NULL,
          description    TEXT NOT NULL,
          status         TEXT NOT NULL,
          error          TEXT,
          reverts_run_id TEXT,
          change         JSONB NOT NULL
        );
        CREATE INDEX IF NOT EXISTS log_entries_run_id_idx ON log_entries (run_id);
      `)
      .then(() => undefined)
      .catch((err) => {
        schemaReady = null; 
        throw err;
      });
  }
  return schemaReady;
}

function rowToEntry(row: any): LogEntry {
  return {
    id: row.id,
    runId: row.run_id,
    timestamp: new Date(row.logged_at).toISOString(),
    source: row.source,
    action: row.action,
    description: row.description,
    change: row.change,
    status: row.status,
    ...(row.error ? { error: row.error } : {}),
    ...(row.reverts_run_id ? { revertsRunId: row.reverts_run_id } : {}),
  };
}

export function newRunId(): string {
  return randomUUID();
}

export function newLogEntry(
  fields: Omit<LogEntry, "id" | "timestamp">
): LogEntry {
  return { id: randomUUID(), timestamp: new Date().toISOString(), ...fields };
}

export async function appendLog(entry: LogEntry): Promise<void> {
  await ensureSchema();
  await pool.query(
    `INSERT INTO log_entries
       (id, run_id, logged_at, source, action, description, status, error, reverts_run_id, change)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (id) DO NOTHING`,
    [
      entry.id,
      entry.runId,
      entry.timestamp,
      entry.source,
      entry.action,
      entry.description,
      entry.status,
      entry.error ?? null,
      entry.revertsRunId ?? null,
      JSON.stringify(entry.change),
    ]
  );
}

export async function readLogs(): Promise<LogEntry[]> {
  await ensureSchema();
  const result = await pool.query("SELECT * FROM log_entries ORDER BY seq DESC");
  return result.rows.map(rowToEntry);
}

export async function readLogsByRun(runId: string): Promise<LogEntry[]> {
  await ensureSchema();
  const result = await pool.query(
    "SELECT * FROM log_entries WHERE run_id = $1 ORDER BY seq DESC",
    [runId]
  );
  return result.rows.map(rowToEntry);
}

export async function closeLog(): Promise<void> {
  await pool.end();
}