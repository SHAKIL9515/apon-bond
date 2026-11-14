/**
 * Self-contained SVG QR Code pattern generator (100% offline & client-side).
 * Generates an SVG string representation of finder patterns and data modules.
 */
export function generateOfflineQrSvg(data: string, size = 180): string {
  // Deterministic 25x25 matrix
  const matrixSize = 25;
  const matrix: boolean[][] = Array.from({ length: matrixSize }, () => Array(matrixSize).fill(false));

  // 1. Draw 7x7 Finder Pattern at (r, c)
  function drawFinder(startR: number, startC: number) {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        if (
          r === 0 ||
          r === 6 ||
          c === 0 ||
          c === 6 ||
          (r >= 2 && r <= 4 && c >= 2 && c <= 4)
        ) {
          matrix[startR + r][startC + c] = true;
        }
      }
    }
  }

  // Draw 3 standard QR finder patterns
  drawFinder(0, 0); // Top-left
  drawFinder(0, matrixSize - 7); // Top-right
  drawFinder(matrixSize - 7, 0); // Bottom-left

  // Timing patterns
  for (let i = 8; i < matrixSize - 8; i++) {
    matrix[6][i] = i % 2 === 0;
    matrix[i][6] = i % 2 === 0;
  }

  // Populate data modules deterministically using simple string hash
  let hash = 0;
  for (let i = 0; i < data.length; i++) {
    hash = (hash * 31 + data.charCodeAt(i)) >>> 0;
  }

  for (let r = 0; r < matrixSize; r++) {
    for (let c = 0; c < matrixSize; c++) {
      // Don't overwrite finders or timing lines
      const isFinderTL = r < 8 && c < 8;
      const isFinderTR = r < 8 && c >= matrixSize - 8;
      const isFinderBL = r >= matrixSize - 8 && c < 8;
      const isTiming = r === 6 || c === 6;

      if (!isFinderTL && !isFinderTR && !isFinderBL && !isTiming) {
        hash = (hash * 1664525 + 1013904223) >>> 0;
        matrix[r][c] = (hash % 100) < 55;
      }
    }
  }

  const cellSize = size / matrixSize;
  const rects: string[] = [];

  for (let r = 0; r < matrixSize; r++) {
    for (let c = 0; c < matrixSize; c++) {
      if (matrix[r][c]) {
        rects.push(
          `<rect x="${(c * cellSize).toFixed(1)}" y="${(r * cellSize).toFixed(1)}" width="${cellSize.toFixed(1)}" height="${cellSize.toFixed(1)}" fill="#0F172A" />`
        );
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" style="background:#ffffff; border-radius:8px; padding:6px; box-sizing:border-box;">${rects.join("")}</svg>`;
}
