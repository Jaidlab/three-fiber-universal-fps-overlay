// hand-drawn 9 px tall glyphs for the 16 px toolbar icon, where antialiased vector text turns to mush
const glyphRows: Record<string, Array<string>> = {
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
const measure = (text: string, gap: number) => [...text].reduce((width, character, index) => width + glyphRows[character][0].length + (index > 0 ? gap : 0), 0)

// returns false if the text cannot be drawn pixel-perfect into the given square
export const drawPixelText = (fillRect: (x: number, y: number, width: number, height: number) => void, text: string, size: number) => {
  if ([...text].some(character => !Object.hasOwn(glyphRows, character))) {
    return false
  }
  const maxExtent = size - 2
  const gap = measure(text, 2) <= maxExtent ? 2 : 1
  const width = measure(text, gap)
  const scale = Math.floor(Math.min(maxExtent / width, maxExtent / glyphHeight))
  if (scale < 1) {
    return false
  }
  let x = Math.floor((size - width * scale) / 2)
  const y = Math.floor((size - glyphHeight * scale) / 2)
  for (const character of text) {
    const rows = glyphRows[character]
    for (const [rowIndex, row] of rows.entries()) {
      for (const [column, pixel] of [...row].entries()) {
        if (pixel === '#') {
          fillRect(x + column * scale, y + rowIndex * scale, scale, scale)
        }
      }
    }
    x += (rows[0].length + gap) * scale
  }
  return true
}
