import type { Request, Response } from "express";
import { fetchProducts, type Product } from "../shopify/products.js";
import { planPriceChange } from "../batch/plan.js";
import { applyChanges } from "../batch/apply.js";
import { appendLog, newLogEntry, newRunId, readLogsByRun } from "../log/logger.js";
import { csrfField } from "./csrf.js";
import { escapeHtml, layout } from "./html.js";
import { TAGS, describeBatch, parseBatchInput } from "./validate.js";

const TITLE = "Sandkorn Batch";

function renderForm(error?: string, values: { tag?: string; percent?: string } = {}) {
  const options = TAGS.map(
    (t) =>
      `<option value="${t}"${values.tag === t ? " selected" : ""}>${t}</option>`
  ).join("");

  return `
    ${error ? `<p class="error">${escapeHtml(error)}</p>` : ""}
    <form method="post" action="/preview">
      ${csrfField()}
      <label>Products with tag
        <select name="tag">${options}</select>
      </label>
      <label>Price change in % (negative = discount)
        <input name="percent" inputmode="decimal" value="${escapeHtml(values.percent ?? "-20")}" required>
      </label>
      <button type="submit">Preview</button>
    </form>`;
}

export function showHome(_req: Request, res: Response) {
  res.send(layout(TITLE, renderForm()));
}

function variantLabels(products: Product[]) {
  const labels = new Map<string, { product: string; variant: string }>();
  for (const p of products) {
    for (const v of p.variants) {
      labels.set(v.id, { product: p.title, variant: v.title });
    }
  }
  return labels;
}

export async function previewBatch(req: Request, res: Response) {
  const { input, error } = parseBatchInput(req.body);
  if (!input) {
    const values = { tag: req.body?.tag, percent: req.body?.percent };
    return res.status(400).send(layout(TITLE, renderForm(error, values)));
  }

  const products = await fetchProducts(input.tag);
  const changes = planPriceChange(products, input.percent);
  const description = describeBatch(input);
  const runId = newRunId();

  for (const change of changes) {
    await appendLog(
      newLogEntry({
        runId,
        source: "web",
        action: "preview",
        description,
        change,
        status: "planned",
      })
    );
  }

  if (changes.length === 0) {
    return res.send(
      layout(
        TITLE,
        `<p>Nothing to change. Products with the tag are either missing or already on sale.</p>
         <p><a href="/">Back</a></p>`
      )
    );
  }

  const labels = variantLabels(products);
  const rows = changes
    .filter((c) => c.field === "price") // one row per variant
    .map((c) => {
      const label = labels.get(c.variantId);
      return `<tr>
        <td>${escapeHtml(label?.product)}</td>
        <td>${escapeHtml(label?.variant)}</td>
        <td>${escapeHtml(c.oldValue)}</td>
        <td>${escapeHtml(c.newValue)}</td>
      </tr>`;
    })
    .join("");

  const body = `
    <p>${escapeHtml(description)}. Nothing has been changed yet.</p>
    <table>
      <thead><tr><th>Product</th><th>Variant</th><th>Current price</th><th>New price</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <form method="post" action="/apply">
      ${csrfField()}
      <input type="hidden" name="tag" value="${escapeHtml(input.tag)}">
      <input type="hidden" name="percent" value="${escapeHtml(input.percent)}">
      <input type="hidden" name="runId" value="${escapeHtml(runId)}">
      <input type="hidden" name="expected" value="${changes.length}">
      <button type="submit" class="danger">Apply to shop</button>
      <a href="/">Cancel</a>
    </form>`;

  res.send(layout("Preview", body));
}

export async function applyBatch(req: Request, res: Response) {
  const { input, error } = parseBatchInput(req.body);
  if (!input) {
    return res.status(400).send(layout(TITLE, renderForm(error)));
  }

  const runId = typeof req.body.runId === "string" ? req.body.runId : "";
  if (!/^[0-9a-f-]{36}$/.test(runId)) {
    return res.status(400).send("Invalid run id");
  }

  const existing = await readLogsByRun(runId);
  if (existing.some((e) => e.action !== "preview")) {
    return res.status(409).send(
      layout(
        TITLE,
        `<p class="error">This preview has already been applied. Start a new preview.</p>
        <p><a href="/">Start again</a></p>`
      )
    );
  }
  
  const expected = Number(req.body.expected);

  const products = await fetchProducts(input.tag);
  const changes = planPriceChange(products, input.percent);

  if (changes.length !== expected) {
    return res.status(409).send(
      layout(
        TITLE,
        `<p class="error">The shop changed since the preview (expected ${escapeHtml(expected)} changes, found ${changes.length}). Nothing was applied.</p>
         <p><a href="/">Start again</a></p>`
      )
    );
  }

  const result = await applyChanges(changes, {
    runId,
    description: describeBatch(input),
  });

  const statusClass = result.failed > 0 ? "error" : "ok";
  res.send(
    layout(
      "Done",
      `<p class="${statusClass}">${result.ok} products updated, ${result.failed} failed.</p>
       <p><a href="/logs?run=${encodeURIComponent(runId)}">View log for this run</a></p>
       <p><a href="/">Back</a></p>`
    )
  );
}