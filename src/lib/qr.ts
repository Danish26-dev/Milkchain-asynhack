/**
 * Generates a QR-*looking* module matrix for decorative use only.
 * It contains finder patterns for visual familiarity but encodes no data
 * and will not scan. It must never be presented as a real product code.
 */
export function decorativeQrMatrix(size = 25, seed = 8912): boolean[][] {
  let s = seed
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }

  const m: boolean[][] = Array.from({ length: size }, () => Array.from({ length: size }, () => rand() > 0.52))

  const finder = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r
        const cc = c0 + c
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue
        const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3))
        m[rr][cc] = ring !== 2 && ring !== 4
      }
    }
  }
  finder(0, 0)
  finder(0, size - 7)
  finder(size - 7, 0)
  return m
}
