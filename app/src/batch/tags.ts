export function parseTags(value: string | null): string[] {
  if (!value) return [];
  return value.split(",").map((t) => t.trim()).filter(Boolean);
}

export function formatTags(tags: string[]): string {
  return tags.join(", ");
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function hasTag(tags: string[], tag: string): boolean {
  return tags.some((t) => same(t, tag));
}

export function addTag(tags: string[], tag: string): string[] {
  return hasTag(tags, tag) ? tags : [...tags, tag];
}

export function removeTag(tags: string[], tag: string): string[] {
  return tags.filter((t) => !same(t, tag));
}

export function sameTagSet(a: string[], b: string[]): boolean {
  const normalize = (list: string[]) =>
    list.map((t) => t.toLowerCase()).sort().join("|");
  return normalize(a) === normalize(b);
}