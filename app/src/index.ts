import express from "express";
import { config } from "./config.js";
import { basicAuth } from "./web/auth.js";
import { requireCsrf } from "./web/csrf.js";
import { showLogs } from "./web/logs-page.js";
import { showHome, previewBatch, applyBatch } from "./web/batch-pages.js";
import { showRuns, undoHandler } from "./web/runs-page.js";

const app = express();

app.get("/health", (_req, res) => {
  res.send("ok");
});

app.use(basicAuth);
app.use(express.urlencoded({ extended: false }));

app.get("/", showHome);
app.post("/preview", requireCsrf, previewBatch);
app.post("/apply", requireCsrf, applyBatch);
app.get("/logs", showLogs);
app.get("/runs", showRuns);
app.post("/undo", requireCsrf, undoHandler);

app.listen(config.port, () => {
  console.log(`Listening on http://localhost:${config.port}`);
});