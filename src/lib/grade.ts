import type { Alias } from "../data/types.ts";

const EDGE_PUNCT = /^[,.?!"“”]+|[,.?!"“”]+$/g;

/** Compare tokens without case, curly apostrophes, or sentence punctuation. */
export function normalizeToken(raw: string): string {
  return raw
    .trim()
    .replace(/[’‘ʼ′]/g, "'")
    .replace(/：/g, ":")
    .replace(/＆/g, "&")
    .replace(/＋/g, "+")
    .replace(/[–—]/g, "-")
    .replace(EDGE_PUNCT, "")
    .toLowerCase();
}

export function tokenize(sentence: string): string[] {
  return sentence
    .replace(/[’‘]/g, "'")
    .replace(/[,.?!"“”！？。、，；]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

/** Per-word match. True means that slot is accepted. */
export function gradeWords(
  input: readonly string[],
  expected: readonly string[],
  aliases?: readonly Alias[],
): boolean[] {
  const result = expected.map(
    (word, index) => normalizeToken(input[index] ?? "") === normalizeToken(word),
  );

  for (const alias of aliases ?? []) {
    const slice = expected.slice(alias.start, alias.start + alias.count).map((_, offset) =>
      normalizeToken(input[alias.start + offset] ?? ""),
    );
    const expectedSlice = expected
      .slice(alias.start, alias.start + alias.count)
      .map((word) => normalizeToken(word));
    const wordwise = slice.length === alias.count && slice.every((word, index) => word === expectedSlice[index]);
    const collapsed =
      slice.length === alias.count &&
      alias.forms.some((form) => normalizeToken(form) === slice[0]) &&
      slice.slice(1).every((word) => word === "");
    if (wordwise || collapsed) {
      for (let offset = 0; offset < alias.count; offset += 1) {
        result[alias.start + offset] = true;
      }
    }
  }

  return result;
}
