// Antialiased vector text is hard to read on a 16 px toolbar icon.
const glyphs: Partial<Record<string, Array<string>>> = {
  0: ['.##.', '#..#', '#..#', '#..#', '#..#', '#..#', '#..#', '#..#', '.##.'],
  1: ['..#.', '.##.', '#.#.', '..#.', '..#.', '..#.', '..#.', '..#.', '.###'],
  2: ['.##.', '#..#', '...#', '...#', '..#.', '.#..', '#...', '#...', '####'],
  3: ['.##.', '#..#', '...#', '...#', '.##.', '...#', '...#', '#..#', '.##.'],
  4: ['...#', '..##', '.#.#', '#..#', '#..#', '####', '...#', '...#', '...#'],
  5: ['####', '#...', '#...', '###.', '...#', '...#', '...#', '#..#', '.##.'],
  6: ['.##.', '#..#', '#...', '#...', '###.', '#..#', '#..#', '#..#', '.##.'],
  7: ['####', '...#', '...#', '..#.', '..#.', '.#..', '.#..', '.#..', '.#..'],
  8: ['.##.', '#..#', '#..#', '#..#', '.##.', '#..#', '#..#', '#..#', '.##.'],
  9: ['.##.', '#..#', '#..#', '#..#', '.###', '...#', '...#', '#..#', '.##.'],
  '.': ['.', '.', '.', '.', '.', '.', '.', '.', '#'],
  '–': ['...', '...', '...', '...', '###', '...', '...', '...', '...'],
  F: ['####', '#...', '#...', '###.', '#...', '#...', '#...', '#...', '#...'],
  G: ['.##.', '#..#', '#...', '#...', '#.##', '#..#', '#..#', '#..#', '.##.'],
  U: ['#..#', '#..#', '#..#', '#..#', '#..#', '#..#', '#..#', '#..#', '.##.'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#', '#...#', '#...#'],
  P: ['###.', '#..#', '#..#', '#..#', '###.', '#...', '#...', '#...', '#...'],
  s: ['....', '....', '....', '.###', '#...', '.##.', '...#', '...#', '###.'],
  S: ['.##.', '#..#', '#...', '#...', '.##.', '...#', '...#', '#..#', '.##.'],
}
const glyphHeight = 9
const widthOf = (text: ReadonlyArray<Array<string>>, gap: number) => text.reduce((width, [row]) => width + row.length + gap, -gap)

/** returns false without drawing if a glyph is missing or the text doesn’t fit */
export const drawPixelText = (fillRect: (x: number, y: number, width: number, height: number) => void, text: string, size: number) => {
  const letters = Array.from(text, character => glyphs[character] ?? [])
  if (letters.some(rows => !rows.length)) {
    return false
  }
  const maxExtent = size - 2
  const gap = widthOf(letters, 2) <= maxExtent ? 2 : 1
  const width = widthOf(letters, gap)
  const scale = Math.floor(Math.min(maxExtent / width, maxExtent / glyphHeight))
  if (scale < 1) {
    return false
  }
  let x = Math.floor((size - width * scale) / 2)
  const y = Math.floor((size - glyphHeight * scale) / 2)
  for (const rows of letters) {
    for (const [rowIndex, row] of rows.entries()) {
      for (const {index} of row.matchAll(/#/g)) {
        fillRect(x + index * scale, y + rowIndex * scale, scale, scale)
      }
    }
    x += (rows[0].length + gap) * scale
  }
  return true
}
