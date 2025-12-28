import React, { useEffect, useRef, useState } from "react";

type Props = {
  width: number;
  height: number;
  gridSize: number;
  lineWidth?: number;
  onGridChanged?: (gridset: Set<string>) => void;
};

function UseHiDPICanvas(
  canvas: HTMLCanvasElement | null,
  width: number,
  height: number
) {
  useEffect(() => {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }, [canvas, width, height]);
}

export default function CanvasGrid({
  width,
  height,
  gridSize,
  lineWidth = 8,
  onGridChanged,
}: Props) {
  const gridCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);

  UseHiDPICanvas(gridCanvasRef.current, width, height);
  UseHiDPICanvas(drawCanvasRef.current, width, height);

  const cellSizeX = width / gridSize;
  const cellSizeY = width / gridSize;

  const [isDrawing, setIsDrawing] = useState(false);
  const [lastPoint, setLastPoint] = useState<{ x: number; y: number } | null>(
    null
  );
  const [occupied, setOccupied] = useState<Set<string>>(new Set());

  // this is where grid lines would go, but i don't really want those
  useEffect(() => {
    const canvas = gridCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, width, height);

    drawOccupiedOverlay(ctx, occupied, cellSizeX, cellSizeY);
    onGridChanged?.(occupied);
  }, [occupied]);

  useEffect(() => {
    const drawCanvas = drawCanvasRef.current;
    if (!drawCanvas) return;

    const ctx = drawCanvas.getContext("2d")!;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = "#0078d4";
    ctx.lineWidth = lineWidth;

    const getPos = (e: PointerEvent) => {
      const rect = drawCanvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const onDown = (e: PointerEvent) => {
      drawCanvas.setPointerCapture(e.pointerId);

      // get position of pointer
      setIsDrawing(true);
      const p = getPos(e);
      setLastPoint(p);

      // draw path
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + 0.01, p.y + 0.01); // not super sure why this is needed
      ctx.stroke();

      setOccupied((prev) => {
        const next = new Set(prev);
        markStrokeCells(next, p, p, cellSizeX, cellSizeY, gridSize, lineWidth);
        return next;
      });
    };

    const onMove = (e: PointerEvent) => {
      if (!isDrawing || !lastPoint) return;

      const p = getPos(e);

      ctx.beginPath();
      ctx.moveTo(lastPoint.x, lastPoint.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();

      setOccupied((prev) => {
        const next = new Set(prev);
        markStrokeCells(
          next,
          lastPoint,
          p,
          cellSizeX,
          cellSizeY,
          gridSize,
          lineWidth
        );
        return next;
      });

      setLastPoint(p);
    };

    const onUpOrLeave = (e: PointerEvent) => {
      setIsDrawing(false);
      setLastPoint(null);
      drawCanvas.releasePointerCapture(e.pointerId);
    };

    drawCanvas.addEventListener("pointerdown", onDown);
    drawCanvas.addEventListener("pointermove", onMove);
    drawCanvas.addEventListener("pointerup", onUpOrLeave);
    drawCanvas.addEventListener("pointerleave", onUpOrLeave);

    return () => {
      drawCanvas.removeEventListener("pointerdown", onDown);
      drawCanvas.removeEventListener("pointermove", onMove);
      drawCanvas.removeEventListener("pointerup", onUpOrLeave);
      drawCanvas.removeEventListener("pointerleave", onUpOrLeave);
    };
  }, [isDrawing, lastPoint, lineWidth, cellSizeX, cellSizeY, gridSize]);

  const clearAll = () => {
    const dctx = drawCanvasRef.current?.getContext("2d");
    dctx?.clearRect(0, 0, width, height);
    setOccupied(new Set());
  };

  const exportGrid = () => {
    const matrix: number[][] = Array.from({ length: gridSize }, () =>
      Array(gridSize).fill(0)
    );
    for (const key of occupied) {
      const [iStr, jStr] = key.split(",");
      const i = parseInt(iStr, 10);
      const j = parseInt(jStr, 10);
      if (
        !Number.isNaN(i) &&
        !Number.isNaN(j) &&
        i >= 0 &&
        j >= 0 &&
        i < gridSize &&
        j < gridSize
      ) {
        matrix[j][i] = 1;
      }
    }

    // this is where the code for sending the encoded matrix would go
  };

  return (
    <div
      style={{
        position: "relative",
        width,
        height,
        border: "1px solid #ccc",
        userSelect: "none",
      }}
    >
      <canvas ref={gridCanvasRef} style={{ position: "absolute", inset: 0 }} />
      <canvas ref={drawCanvasRef} style={{ position: "absolute", inset: 0 }} />
      <div
        style={{
          position: "absolute",
          top: 8,
          left: 8,
          display: "flex",
          gap: 8,
        }}
      >
        <button onClick={clearAll}>Clear</button>
        <button onClick={exportGrid}>Send Grid</button>
      </div>
    </div>
  );
}

function markStrokeCells(
  occupied: Set<string>,
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  cellW: number,
  cellH: number,
  gridSize: number,
  lineWidthPx: number
) {
  const i0 = clamp(Math.floor(p0.x / cellW), 0, gridSize - 1);
  const j0 = clamp(Math.floor(p0.y / cellH), 0, gridSize - 1);
  const i1 = clamp(Math.floor(p1.x / cellW), 0, gridSize - 1);
  const j1 = clamp(Math.floor(p1.y / cellH), 0, gridSize - 1);

  const cells = bresenhamSupercover(i0, j0, i1, j1);

  const brushRadiusCells = Math.max(
    Math.ceil(Math.max(lineWidthPx / cellW, lineWidthPx / cellH) / 2),
    0
  );

  for (const [i, j] of cells) {
    expandNeighbors(occupied, i, j, brushRadiusCells, gridSize);
  }
}

function bresenhamSupercover(
  x0: number,
  y0: number,
  x1: number,
  y1: number
): Array<[number, number]> {
  const cells: Array<[number, number]> = [];
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    cells.push([x0, y0]);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;

    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
  return cells;
}

function expandNeighbors(
  occupied: Set<string>,
  i: number,
  j: number,
  r: number,
  gridSize: number
) {
  for (let di = -r; di <= r; di++) {
    for (let dj = -r; dj <= r; dj++) {
      if (di * di + dj * dj <= r * r) {
        const ii = clamp(i + di, 0, gridSize - 1);
        const jj = clamp(j + dj, 0, gridSize - 1);
        occupied.add(`${ii},${jj}`);
      }
    }
  }
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function drawOccupiedOverlay(
  ctx: CanvasRenderingContext2D,
  occupied: Set<string>,
  cellW: number,
  cellH: number
) {
  ctx.save();
  ctx.fillStyle = "rgba(0, 120, 212, 0.18)";
  for (const key of occupied) {
    const [iStr, jStr] = key.split(",");
    const i = parseInt(iStr, 10);
    const j = parseInt(jStr, 10);
    const x = i * cellW;
    const y = j * cellH;
    ctx.fillRect(x, y, cellW, cellH);
  }
  ctx.restore();
}
