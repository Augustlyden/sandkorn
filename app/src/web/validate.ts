export const TAGS = ["summer", "winter"] as const;

export interface BatchInput {
  tag: string;
  percent: number;
}

export function parseBatchInput(body: any): { input?: BatchInput; error?: string } {
  const tag = typeof body?.tag === "string" ? body.tag : "";
  if (!(TAGS as readonly string[]).includes(tag)) {
    return { error: "Choose a valid tag." };
  }

  const percent = Number(String(body?.percent ?? "").trim().replace(",", "."));
  if (!Number.isFinite(percent) || percent === 0) {
    return { error: "Percent must be a number other than 0." };
  }
  if (percent < -90 || percent > 100) {
    return { error: "Percent must be between -90 and 100." };
  }

  return { input: { tag, percent } };
}

export function describeBatch(input: BatchInput): string {
  const sign = input.percent > 0 ? "+" : "";
  return `price ${sign}${input.percent}% on tag ${input.tag}`;
}