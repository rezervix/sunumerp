/**
 * History Manager (Undo / Redo Engine)
 * Tüm pano düzenleme işlemlerini (nesneler, bağlantılar, çerçeveler, katmanlar,
 * zihin haritası, gruplar, toplu düzenlemeler) kapsayan gerçek işlem geçmişi.
 */

import type { BoardConnection, BoardFrame, BoardLayer, BoardObject } from "./types"

export interface CanvasStateSnapshot {
  objects: BoardObject[]
  connections: BoardConnection[]
  frames: BoardFrame[]
  layers: BoardLayer[]
}

export interface HistoryEntry {
  id: string
  label: string
  timestamp: string
  snapshot: CanvasStateSnapshot
}

export class HistoryManager {
  private past: HistoryEntry[] = []
  private future: HistoryEntry[] = []
  private readonly maxEntries: number

  constructor(maxEntries = 80) {
    this.maxEntries = maxEntries
  }

  private clone(state: CanvasStateSnapshot): CanvasStateSnapshot {
    return JSON.parse(JSON.stringify(state))
  }

  public reset(initialState: CanvasStateSnapshot, label = "Pano yüklendi"): void {
    this.past = [
      {
        id: `h-${Date.now()}`,
        label,
        timestamp: new Date().toISOString(),
        snapshot: this.clone(initialState),
      },
    ]
    this.future = []
  }

  public push(nextState: CanvasStateSnapshot, label: string): void {
    this.past.push({
      id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      timestamp: new Date().toISOString(),
      snapshot: this.clone(nextState),
    })
    if (this.past.length > this.maxEntries) {
      this.past.shift()
    }
    this.future = []
  }

  public canUndo(): boolean {
    return this.past.length > 1
  }

  public canRedo(): boolean {
    return this.future.length > 0
  }

  public undo(): { snapshot: CanvasStateSnapshot; label: string } | null {
    if (!this.canUndo()) return null
    const current = this.past.pop()!
    this.future.push(current)
    const previous = this.past[this.past.length - 1]
    return {
      snapshot: this.clone(previous.snapshot),
      label: current.label,
    }
  }

  public redo(): { snapshot: CanvasStateSnapshot; label: string } | null {
    if (!this.canRedo()) return null
    const next = this.future.pop()!
    this.past.push(next)
    return {
      snapshot: this.clone(next.snapshot),
      label: next.label,
    }
  }

  public getTimeline(): { past: Array<{ id: string; label: string; timestamp: string }>; future: Array<{ id: string; label: string; timestamp: string }> } {
    return {
      past: this.past.map(({ id, label, timestamp }) => ({ id, label, timestamp })),
      future: [...this.future].reverse().map(({ id, label, timestamp }) => ({ id, label, timestamp })),
    }
  }
}
