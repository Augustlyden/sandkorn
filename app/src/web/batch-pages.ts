import type { Request, Response } from "express";
import { fetchProducts, type Product } from "../shopify/products.js";
import { planBatch } from "../batch/plan.js";
import { applyChanges } from "../batch/apply.js";
import type { BatchInput, Change } from "../batch/types.js";
import { appendLog, newLogEntry, newRunId, readLogsByRun } from "../log/logger.js";
import { csrfField } from "./csrf.js";
import { escapeHtml, layout } from "./html.js";
import { TAGS, describeBatch, parseBatchInput } from "./validate.js";

const TITLE = "Sandkorn Batch";
type Values = Record<string, string>;

function toValues(body: unknown): Values {
  const values: Values = {};
  if (body && typeof body === "object") {
    for (const [key, value] of Object.entries(body)) {
      if (typeof value === "string") values[key] = value;
    }
  }
  return values;
}

function tagSelect(values: Values): string {
  const options = TAGS.map(
    (t) => `<option value="${t}"${values.tag === t ? " selected" : ""}>${t}</option>`
  ).join("");
  return `<label>Products with tag <select name="tag">${options}</select></label>`;
}

function renderHome(error?: string, values: Values = {}): string {
  const v = (name: string, fallback = "") => escapeHtml(values[name] ?? fallback);
  const modeOption = (mode: string, label: string) =>
    `<option value="${mode}"${values.mode === mode ? " selected" : ""}>${label}</option>`;

  return `
    ${error ? `<p class="error">${escapeHtml(error)}</p>` : ""}

    <h2>Change price</h2>
    <form method="post" action="/preview">
      ${csrfField()}
      <input type="hidden" name="kind" value="price">
      ${tagSelect(values)}
      <label>Price change in % (negative = discount)
        <input name="percent" inputmode="decimal" value="${v("percent", "-20")}" required>
      </label>
      <button type="submit">Preview</button>
    </form>

    <h2>Change tags</h2>
    <form method="post" action="/preview">
      ${csrfField()}
      <input type="hidden" name="kind" value="tags">
      ${tagSelect(values)}
      <label>Action
        <select name="mode">
          ${modeOption("add", "Add tag")}
          ${modeOption("remove", "Remove tag")}
          ${modeOption("replace", "Replace tag")}
        </select>
      </label>
      <label>Tag
        <input name="value" value="${v("value")}" required>
      </label>
      <label>New tag (only for Replace)
        <input name="replacement" value="${v("replacement")}">
      </label>
      <button type="submit">Preview</button>
    </form>

    <h2>Change product type</h2>
    <form method="post" action="/preview">
      ${csrfField()}
      <input type="hidden" name="kind" value="productType">
      ${tagSelect(values)}
      <label>New product type
        <input name="value" value="${v("value")}" required>
      </label>
      <button type="submit">Preview</button>
    </form>
    
    <h2>Change stock</h2>
    <form method="post" action="/preview">
      ${csrfField()}
      <input type="hidden" name="kind" value="inventory">
      ${tagSelect(values)}
      <label>Action
        <select name="mode">
          ${modeOption("set", "Set stock to")}
          ${modeOption("increase", "Increase stock by")}
          ${modeOption("decrease", "Decrease stock by")}
        </select>
      </label>
      <label>Amount
        <input name="amount" inputmode="numeric" value="${v("amount")}" required>
      </label>
      <button type="submit">Preview</button>
    </form>`;
}

export function showHome(_req: Request, res: Response) {
  res.send(layout(TITLE, renderHome()));
}

function hiddenFields(input: BatchInput): string {
  const fields: Record<string, string | number> = { kind: input.kind, tag: input.tag };
  if (input.kind === "price") fields.percent = input.percent;
  if (input.kind === "tags") {
    fields.mode = input.mode;
    fields.value = input.value;
    fields.replacement = input.replacement;
  }
  if (input.kind === "productType") fields.value = input.value;
  if (input.kind === "inventory") {
    fields.mode = input.mode;
    fields.amount = input.amount;
  }

  return Object.entries(fields)
    .map(([name, value]) => `<input type="hidden" name="${name}" value="${escapeHtml(value)}">`)
    .join("");
}

function consequenceNote(input: BatchInput): string {
  if (input.kind !== "tags") return "";
  const seasonal = [input.value, input.replacement].filter((t) =>
    TAGS.some((s) => s === t.toLowerCase())
  );
  if (seasonal.length === 0) return "";
  return `<p class="skipped">Note: the tags summer and winter control the collections and the colour theme in the shop. This change moves products between them.</p>`;
}

function renderPreviewTable(products: Product[], changes: Change[]): string {
  const productTitles = new Map(products.map((p) => [p.id, p.title]));
  const variantTitles = new Map<string, string>();
  for (const p of products) {
    for (const v of p.variants) variantTitles.set(v.id, v.title);
  }

  const field = changes[0].field; 
  const rows = changes.filter((c) => c.field === field);

  if (field === "price") {
    const body = rows
      .map(
        (c) => `<tr>
          <td>${escapeHtml(productTitles.get(c.productId))}</td>
          <td>${escapeHtml(variantTitles.get(c.variantId ?? ""))}</td>
          <td>${escapeHtml(c.oldValue)}</td>
          <td>${escapeHtml(c.newValue)}</td>
        </tr>`
      )
      .join("");
    return `<table>
      <thead><tr><th>Product</th><th>Variant</th><th>Current price</th><th>New price</th></tr></thead>
      <tbody>${body}</tbody>
    </table>`;
  }

  if (field === "inventory") {
    const locationNames = new Map<string, string>();
    for (const p of products) {
      for (const v of p.variants) {
        for (const s of v.stock) locationNames.set(s.locationId, s.locationName);
      }
    }
    const body = rows
      .map(
        (c) => `<tr>
          <td>${escapeHtml(productTitles.get(c.productId))}</td>
          <td>${escapeHtml(variantTitles.get(c.variantId ?? ""))}</td>
          <td>${escapeHtml(locationNames.get(c.locationId ?? ""))}</td>
          <td>${escapeHtml(c.oldValue)}</td>
          <td>${escapeHtml(c.newValue)}</td>
        </tr>`
      )
      .join("");
    return `<table>
      <thead><tr><th>Product</th><th>Variant</th><th>Location</th><th>Current stock</th><th>New stock</th></tr></thead>
      <tbody>${body}</tbody>
    </table>`;
  }

  const label = field === "tags" ? "tags" : "type";
  const body = rows
    .map(
      (c) => `<tr>
        <td>${escapeHtml(productTitles.get(c.productId))}</td>
        <td>${escapeHtml(c.oldValue || "–")}</td>
        <td>${escapeHtml(c.newValue || "–")}</td>
      </tr>`
    )
    .join("");
  return `<table>
    <thead><tr><th>Product</th><th>Current ${label}</th><th>New ${label}</th></tr></thead>
    <tbody>${body}</tbody>
  </table>`;
}

export async function previewBatch(req: Request, res: Response) {
  const { input, error } = parseBatchInput(req.body);
  if (!input) {
    return res.status(400).send(layout(TITLE, renderHome(error, toValues(req.body))));
  }

  const products = await fetchProducts(input.tag);
  const changes = planBatch(products, input);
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
        `<p>Nothing to change. The products either do not exist or already match.</p>
         <p><a href="/">Back</a></p>`
      )
    );
  }

  const body = `
    <p>${escapeHtml(description)}. Nothing has been changed yet.</p>
    ${consequenceNote(input)}
    ${renderPreviewTable(products, changes)}
    <form method="post" action="/apply">
      ${csrfField()}
      ${hiddenFields(input)}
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
    return res.status(400).send(layout(TITLE, renderHome(error, toValues(req.body))));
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
  const changes = planBatch(products, input);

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
       <p><a href="/runs">Go to runs</a></p>`
    )
  );
}