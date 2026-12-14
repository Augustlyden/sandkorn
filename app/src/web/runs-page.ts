import type { Request, Response } from "express";
import { readLogs } from "../log/logger.js";
import { summarizeRuns, type RunSummary } from "../batch/runs.js";
import { undoRun, UndoError } from "../batch/undo.js";
import { csrfField } from "./csrf.js";
import { escapeHtml, formatTime, layout } from "./html.js";

const MAX_RUNS = 50;

function renderResult(run: RunSummary): string {
  if (run.kind === "preview") {
    return `<span class="planned">preview only, not applied</span>`;
  }
  const parts = [`<span class="ok">${run.okRows} ok</span>`];
  if (run.failedRows > 0) {
    parts.push(`<span class="error">${run.failedRows} failed</span>`);
  }
  if (run.skippedRows > 0) {
    parts.push(`<span class="skipped">${run.skippedRows} skipped</span>`);
  }
  if (run.kind === "apply" && run.appliedRows > 0) {
    if (run.remaining === 0) {
      parts.push(`<span class="planned">(fully undone)</span>`);
    } else if (run.remaining < run.appliedRows) {
      parts.push(`<span class="planned">(partly undone, ${run.remaining} left)</span>`);
    }
  }
  return parts.join(" ");
}

function renderAction(run: RunSummary): string {
  if (!run.canUndo) return "";
  const partly = run.remaining < run.appliedRows;
  const label = partly ? "Retry undo" : "Undo";
  const question = partly
    ? "Retry the undo for the remaining changes?"
    : "Undo this run? The changes it made will be reverted in the shop.";
  return `<form method="post" action="/undo"
      onsubmit="return confirm('${question}')">
      ${csrfField()}
      <input type="hidden" name="runId" value="${escapeHtml(run.runId)}">
      <button type="submit" class="danger">${label}</button>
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
          <th>Items</th><th>Result</th><th></th>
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
    const skippedNote =
      result.skipped > 0
        ? `<p class="skipped">${result.skipped} rows were skipped because the value in the shop no longer matched what this run set (changed outside the app). They are in the log and stay available for a retry.</p>`
        : "";
    res.send(
      layout(
        "Undo done",
        `<p class="${cls}">${result.ok} products restored, ${result.failed} failed.</p>
        ${skippedNote}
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