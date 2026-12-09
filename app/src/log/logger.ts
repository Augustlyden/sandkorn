import { appendFile, mkdir, readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import type { LogEntry } from "./types.js";

const LOG_DIR = path.resolve("data");
const LOG_FILE = path.join(LOG_DIR, "log.jsonl");

export function newRunId(): string {
  return randomUUID();
}

export function newLogEntry(
  fields: Omit<LogEntry, "id" | "timestamp">
): LogEntry {
  return { id: randomUUID(), timestamp: new Date().toISOString(), ...fields };
}

export async function appendLog(entry: LogEntry): Promise<void> {
  await mkdir(LOG_DIR, { recursive: true });
  await appendFile(LOG_FILE, JSON.stringify(entry) + "\n", "utf8");
}

export async function readLogs(): Promise<LogEntry[]> {
  let raw: string;
  try {
    raw = await readFile(LOG_FILE, "utf8");
  } catch (err: any) {
    if (err.code === "ENOENT") return [];
    throw err;
  }

  return raw
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as LogEntry)
    .reverse(); 
}

export async function readLogsByRun(runId: string): Promise<LogEntry[]> {
  return (await readLogs()).filter((e) => e.runId === runId);
}