import type { Change } from "../batch/types.js";

export type LogAction = "preview" | "apply" | "undo";
export type LogStatus = "planned" | "ok" | "error" | "skipped";

export interface LogEntry {
  id: string;
  runId: string;
  timestamp: string; 
  source: string;
  action: LogAction;
  description: string;
  change: Change;
  status: LogStatus;
  error?: string;
  revertsRunId?: string;
}