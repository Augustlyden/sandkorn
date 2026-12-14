import type { BatchInput, TagMode } from "../batch/types.js";

export const TAGS = ["summer", "winter"] as const;

const MODES: TagMode[] = ["add", "remove", "replace"];

const LABEL_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,39}$/u;
const LABEL_RULE =
  "may contain letters, digits, spaces, _ and -, and be at most 40 characters.";

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function parseBatchInput(body: any): { input?: BatchInput; error?: string } {
  const tag = text(body?.tag);
  if (!(TAGS as readonly string[]).includes(tag)) {
    return { error: "Choose a valid tag." };
  }

  switch (text(body?.kind)) {
    case "price": {
      const percent = Number(text(body?.percent).replace(",", "."));
      if (!Number.isFinite(percent) || percent === 0) {
        return { error: "Percent must be a number other than 0." };
      }
      if (percent < -90 || percent > 100) {
        return { error: "Percent must be between -90 and 100." };
      }
      return { input: { kind: "price", tag, percent } };
    }

    case "tags": {
      const mode = text(body?.mode) as TagMode;
      if (!MODES.includes(mode)) return { error: "Choose a valid tag action." };

      const value = text(body?.value);
      if (!LABEL_PATTERN.test(value)) return { error: `The tag ${LABEL_RULE}` };

      let replacement = "";
      if (mode === "replace") {
        replacement = text(body?.replacement);
        if (!LABEL_PATTERN.test(replacement)) {
          return { error: `The new tag ${LABEL_RULE}` };
        }
        if (replacement.toLowerCase() === value.toLowerCase()) {
          return { error: "The new tag must differ from the old one." };
        }
      }
      return { input: { kind: "tags", tag, mode, value, replacement } };
    }

    case "productType": {
      const value = text(body?.value);
      if (!LABEL_PATTERN.test(value)) return { error: `The product type ${LABEL_RULE}` };
      return { input: { kind: "productType", tag, value } };
    }

    default:
      return { error: "Unknown type of change." };
  }
}

export function describeBatch(input: BatchInput): string {
  switch (input.kind) {
    case "price": {
      const sign = input.percent > 0 ? "+" : "";
      return `price ${sign}${input.percent}% on tag ${input.tag}`;
    }
    case "tags":
      if (input.mode === "add") return `add tag "${input.value}" on tag ${input.tag}`;
      if (input.mode === "remove") return `remove tag "${input.value}" on tag ${input.tag}`;
      return `replace tag "${input.value}" with "${input.replacement}" on tag ${input.tag}`;
    case "productType":
      return `set product type to "${input.value}" on tag ${input.tag}`;
  }
}