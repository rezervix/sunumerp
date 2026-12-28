/**
 * Notlar — Saf (İstemci + Sunucu) İki Sürüm Arası Satır Farkı (Diff) Hesaplayıcı
 *
 * Sıfır harici kütüphane ile LCS (Longest Common Subsequence) tabanlı okunabilir fark üretir.
 */

export interface DiffLine {
  type: "equal" | "add" | "remove"
  text: string
  oldLineNo: number | null
  newLineNo: number | null
}

export interface DiffResult {
  lines: DiffLine[]
  addedCount: number
  removedCount: number
  unchangedCount: number
}

export function computeLineDiff(oldText: string, newText: string): DiffResult {
  const oldLines = (oldText || "").replace(/\r\n/g, "\n").split("\n")
  const newLines = (newText || "").replace(/\r\n/g, "\n").split("\n")

  // Çok uzun notlar için makul bellek sınırı (ilk 400 satırda tam LCS)
  const m = Math.min(oldLines.length, 400)
  const n = Math.min(newLines.length, 400)

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0))
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (oldLines[i] === newLines[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1])
      }
    }
  }

  const lines: DiffLine[] = []
  let i = 0
  let j = 0
  let addedCount = 0
  let removedCount = 0
  let unchangedCount = 0

  while (i < m && j < n) {
    if (oldLines[i] === newLines[j]) {
      lines.push({ type: "equal", text: oldLines[i], oldLineNo: i + 1, newLineNo: j + 1 })
      unchangedCount++
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: "remove", text: oldLines[i], oldLineNo: i + 1, newLineNo: null })
      removedCount++
      i++
    } else {
      lines.push({ type: "add", text: newLines[j], oldLineNo: null, newLineNo: j + 1 })
      addedCount++
      j++
    }
  }

  while (i < oldLines.length) {
    lines.push({ type: "remove", text: oldLines[i], oldLineNo: i + 1, newLineNo: null })
    removedCount++
    i++
  }
  while (j < newLines.length) {
    lines.push({ type: "add", text: newLines[j], oldLineNo: null, newLineNo: j + 1 })
    addedCount++
    j++
  }

  return { lines, addedCount, removedCount, unchangedCount }
}
