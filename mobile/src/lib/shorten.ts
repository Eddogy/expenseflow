/**
 * The first words of a long text and "…". Android can shorten a text itself, but it measures the dots
 * in its own font and draws them in ours, so the last dot did not fit; it also stops in the middle of a word.
 */
export function shorten(text: string, most: number): string {
  if (text.length <= most) return text;
  const cut = text.slice(0, most);
  const lastSpace = cut.lastIndexOf(' ');
  // One very long word has no space to stop at
  return `${(lastSpace > most / 2 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:–-]+$/, '')}…`;
}

/** Whether some line, as the phone drew it, ends in the middle of a word. */
export function isWordCut(text: string, lines: readonly string[]): boolean {
  const words = new Set(text.split(/\s+/));
  return lines.some((line) => line.trim() !== '' && line.trim().split(/\s+/).some((word) => !words.has(word)));
}
