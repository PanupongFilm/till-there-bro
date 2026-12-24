const segmenter = new Intl.Segmenter("th", { granularity: "grapheme" });

export function graphemes(text: string): string[] {
  return Array.from(segmenter.segment(text), (part) => part.segment);
}

const INVISIBLE = /[\u00AD\u200B-\u200F\u2060\uFEFF]/g;

/** Form that is stored and shown. NFC, because NFKC would split สระอำ. */
export function cleanText(text: string): string {
  return text.normalize("NFC").replace(INVISIBLE, "").trim();
}

/** Form used only for comparing, so lookalike spellings of สระอำ still match. */
export function foldText(text: string): string {
  return cleanText(text)
    .toLowerCase()
    .replace(/([\u0E48-\u0E4B]?)\u0E4D([\u0E48-\u0E4B]?)\u0E32/g, "$1$2\u0E33");
}
