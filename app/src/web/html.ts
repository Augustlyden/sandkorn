export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/Stockholm" });
}

export function layout(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 2rem; color: #222; }
    table { border-collapse: collapse; width: 100%; font-size: 0.9rem; }
    th, td { border-bottom: 1px solid #ddd; padding: 0.4rem 0.6rem; text-align: left; vertical-align: top; }
    th { background: #f4f4f4; }
    .ok { color: #1a7f37; }
    .error { color: #b3261e; font-weight: 600; }
    .planned { color: #666; }
    .skipped { color: #9a6700; font-weight: 600; }
    nav a { margin-right: 1rem; }
    code { font-size: 0.8rem; }
    .pager a, .pager span { margin-right: 1rem; }
    .pager .disabled { color: #aaa; }
    form { margin: 1rem 0; }
    td form { margin: 0; }
    label { display: block; margin-bottom: 1rem; }
    input, select { display: block; margin-top: 0.3rem; padding: 0.4rem; font: inherit; }
    button { padding: 0.5rem 1rem; font: inherit; cursor: pointer; margin-right: 1rem; }
    button.danger { background: #b3261e; color: #fff; border: 0; border-radius: 4px; }
  </style>
</head>
<body>
  <nav><a href="/">Home</a><a href="/runs">Runs</a><a href="/logs">Logs</a></nav>
  <h1>${escapeHtml(title)}</h1>
  ${body}
</body>
</html>`;
}