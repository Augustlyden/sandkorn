import express from "express";
import { config } from "./config.js";
import { basicAuth } from "./web/auth.js";
import { showLogs } from "./web/logs-page.js";
import { layout } from "./web/html.js";

const app = express();

app.get("/health", (_req, res) => {
  res.send("ok");
});

app.use(basicAuth);

app.get("/", (_req, res) => {
  res.send(layout("Sandkorn Batch", "<p>Batch tools coming in the next step.</p>"));
});

app.get("/logs", showLogs);

app.listen(config.port, () => {
  console.log(`Listening on http://localhost:${config.port}`);
});