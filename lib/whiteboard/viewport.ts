/**
 * Viewport / Camera Manager
 * Sonsuz çalışma alanı koordinat dönüşümleri, imleç odaklı zoom, sığdırma ve viewport culling.
 */

import type { BoardFrame, BoardObject, ViewportState } from "./types"

export const MIN_ZOOM = 0.12
export const MAX_ZOOM = 4.0

export function clampZoom(zoom: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(zoom.toFixed(4))))
}

export function screenToWorld(
  screenX: number,
  screenY: number,
  viewport: ViewportState,
  containerRect: { left: number; top: number }
): { x: number; y: number } {
  return {
    x: (screenX - containerRect.left - viewport.x) / viewport.zoom,
    y: (screenY - containerRect.top - viewport.y) / viewport.zoom,
  }
}

export function worldToScreen(
  worldX: number,
  worldY: number,
  viewport: ViewportState
): { x: number; y: number } {
  return {
    x: worldX * viewport.zoom + viewport.x,
    y: worldY * viewport.zoom + viewport.y,
  }
}

/**
 * İmlecin bulunduğu ekran noktasına göre yakınlaştırma / uzaklaştırma.
 */
export function zoomAtPoint(
  viewport: ViewportState,
  targetZoom: number,
  focalScreenX: number,
  focalScreenY: number,
  containerRect: { left: number; top: number }
): ViewportState {
  const nextZoom = clampZoom(targetZoom)
  const localX = focalScreenX - containerRect.left
  const localY = focalScreenY - containerRect.top
  const worldX = (localX - viewport.x) / viewport.zoom
  const worldY = (localY - viewport.y) / viewport.zoom
  return {
    zoom: nextZoom,
    x: localX - worldX * nextZoom,
    y: localY - worldY * nextZoom,
  }
}

export interface WorldBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
  width: number
  height: number
}

export function computeContentBounds(
  objects: BoardObject[],
  frames: BoardFrame[]
): WorldBounds | null {
  const visibleObjects = objects.filter((o) => !o.hidden)
  const visibleFrames = frames.filter((f) => !f.hidden)
  if (visibleObjects.length === 0 && visibleFrames.length === 0) return null

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const o of visibleObjects) {
    minX = Math.min(minX, o.x)
    minY = Math.min(minY, o.y)
    maxX = Math.max(maxX, o.x + o.width)
    maxY = Math.max(maxY, o.y + o.height)
  }
  for (const f of visibleFrames) {
    minX = Math.min(minX, f.x)
    minY = Math.min(minY, f.y)
    maxX = Math.max(maxX, f.x + f.width)
    maxY = Math.max(maxY, f.y + f.height)
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  }
}

export function fitBoundsToViewport(
  bounds: WorldBounds,
  containerWidth: number,
  containerHeight: number,
  padding = 72,
  maxAutoZoom = 1.4
): ViewportState {
  const availW = Math.max(120, containerWidth - padding * 2)
  const availH = Math.max(120, containerHeight - padding * 2)
  const scaleX = availW / Math.max(1, bounds.width)
  const scaleY = availH / Math.max(1, bounds.height)
  const zoom = clampZoom(Math.min(scaleX, scaleY, maxAutoZoom))

  const centerX = bounds.minX + bounds.width / 2
  const centerY = bounds.minY + bounds.height / 2

  return {
    zoom,
    x: containerWidth / 2 - centerX * zoom,
    y: containerHeight / 2 - centerY * zoom,
  }
}

/**
 * Büyük panolarda performans için görünür alan (viewport culling) sınırlarını hesaplar.
 */
export function getVisibleWorldRect(
  viewport: ViewportState,
  containerWidth: number,
  containerHeight: number,
  overscanPx = 320
): WorldBounds {
  const minX = (-viewport.x - overscanPx) / viewport.zoom
  const minY = (-viewport.y - overscanPx) / viewport.zoom
  const maxX = (containerWidth - viewport.x + overscanPx) / viewport.zoom
  const maxY = (containerHeight - viewport.y + overscanPx) / viewport.zoom
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  }
}

export function isBoxVisible(
  box: { x: number; y: number; width: number; height: number },
  visibleRect: WorldBounds
): boolean {
  return !(
    box.x + box.width < visibleRect.minX ||
    box.x > visibleRect.maxX ||
    box.y + box.height < visibleRect.minY ||
    box.y > visibleRect.maxY
  )
}
