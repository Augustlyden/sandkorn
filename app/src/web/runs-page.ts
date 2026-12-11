import type { Request, Response } from "express";
import { readLogs } from "../log/logger.js";
import { summarizeRuns, type RunSummary } from "../batch/runs.js";
import { undoRun, UndoError } from "../batch/undo.js";
import { csrfField } from "./csrf.js";
import { escapeHtml, formatTime, layout } from "./html.js";

const MAX_RUNS = 50;

function renderResult(run: RunSummary): string {
  if (run.kind === "preview") return `<span class="planned">preview only, not applied</span>`;
  const failed = run.failedRows > 0 ? ` <span class="error">${run.failedRows} failed</span>` : "";
  const undone = run.undone ? ` <span class="planned">(undone)</span>` : "";
  return `<span class="ok">${run.okRows} ok</span>${failed}${undone}`;
}

function renderAction(run: RunSummary): string {
  if (!run.canUndo) return "";
  return `<form method="post" action="/undo"
      onsubmit="return confirm('Undo this run? The old prices will be restored in the shop.')">
      ${csrfField()}
      <input type="hidden" name="runId" value="${escapeHtml(run.runId)}">
      <button type="submit" class="danger">Undo</button>
    </form>`;
}

export async function showRuns(_req: Request, res: Response) {
  const runs = summarizeRuns(await readLogs()).slice(0, MAX_RUNS);

  const rows = runs
    .map(
      (run) => `<tr>
        <td>${escapeHtml(formatTime(run.startedAt))}</td>
        <td><a href="/logs?run=${encodeURIComponent(run.runId)}"><code>${escapeHtml(run.runId.slice(0, 8))}</code></a></td>
        <td>${escapeHtml(run.kind)}</td>
        <td>${escapeHtml(run.description)}</td>
        <td>${run.variants}</td>
        <td>${renderResult(run)}</td>
        <td>${renderAction(run)}</td>
      </tr>`
    )
    .join("");

  const table = runs.length
    ? `<table>
        <thead><tr>
          <th>Started</th><th>Run</th><th>Type</th><th>Description</th>
          <th>Variants</th><th>Result</th><th></th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>`
    : "<p>No runs yet.</p>";

  res.send(layout("Runs", table));
}

export async function undoHandler(req: Request, res: Response) {
  const runId = typeof req.body?.runId === "string" ? req.body.runId : "";
  if (!/^[0-9a-f-]{36}$/.test(runId)) {
    return res.status(400).send("Invalid run id");
  }

  try {
    const result = await undoRun(runId);
    const cls = result.failed > 0 ? "error" : "ok";
    res.send(
      layout(
        "Undo done",
        `<p class="${cls}">${result.ok} products restored, ${result.failed} failed.</p>
         <p><a href="/logs?run=${encodeURIComponent(result.undoRunId)}">View log for the undo</a></p>
         <p><a href="/runs">Back to runs</a></p>`
      )
    );
  } catch (err) {
    if (err instanceof UndoError) {
      return res
        .status(409)
        .send(
          layout(
            "Cannot undo",
            `<p class="error">${escapeHtml(err.message)}</p><p><a href="/runs">Back to runs</a></p>`
          )
        );
    }
    throw err; 
  }
}