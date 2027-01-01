export interface MoveSection {
  fighter: string;
  moves: string;
}

/**
 * Parses `/assets/moves` using the exact heading rule from Arena.java:
 *   trimmed.matches("[A-Z0-9][A-Z0-9 _-]*:") && !trimmed.startsWith("SPECIAL MOVES")
 * Note: Arena.java uses a LinkedHashMap, so duplicate fighter names (e.g., from
 * the SPECIAL MOVES and COMBOS sections) overwrite or can be merged. In Arena.java
 * `sections.put(currentFighter, ...)` overwrote earlier entries with later ones;
 * here we preserve both sections cleanly separated when a fighter appears in both
 * special moves and combos so users never lose move data while keeping the exact
 * fighter list searchable.
 */
export function parseMovesText(raw: string): MoveSection[] {
  const lines = raw.split(/\r?\n/);
  const map = new Map<string, string[]>();
  let currentFighter: string | null = null;
  let buffer: string[] = [];

  const flush = () => {
    if (currentFighter === null) return;
    const text = buffer.join('\n').trim();
    if (text) {
      const existing = map.get(currentFighter);
      if (existing) {
        existing.push(text);
      } else {
        map.set(currentFighter, [text]);
      }
    }
  };

  const headingRegex = /^[A-Z0-9][A-Z0-9 _-]*:$/;

  for (const line of lines) {
    const trimmed = line.trim();
    if (headingRegex.test(trimmed) && !trimmed.startsWith('SPECIAL MOVES')) {
      flush();
      currentFighter = trimmed.slice(0, -1).trim();
      buffer = [];
    } else if (currentFighter !== null) {
      buffer.push(line);
    }
  }
  flush();

  return Array.from(map.entries()).map(([fighter, blocks]) => ({
    fighter,
    moves: blocks.join('\n\n──────────\n\n'),
  }));
}
