declare module "jspdf" {
  export interface JsPDFOptions {
    orientation?: "portrait" | "landscape" | "p" | "l"
    unit?: "pt" | "px" | "in" | "mm" | "cm" | "ex" | "em" | "pc"
    format?: string | number[]
  }

  export class jsPDF {
    constructor(options?: JsPDFOptions)
    internal: {
      pageSize: {
        getWidth(): number
        getHeight(): number
      }
    }
    setFont(fontName: string, fontStyle?: string): this
    setFontSize(size: number): this
    setTextColor(r: number, g?: number, b?: number): this
    text(text: string | string[], x: number, y: number, options?: Record<string, unknown>): this
    line(x1: number, y1: number, x2: number, y2: number): this
    addImage(
      imageData: string | HTMLImageElement | HTMLCanvasElement | Uint8Array,
      format: string,
      x: number,
      y: number,
      w: number,
      h: number,
      alias?: string,
      compression?: string,
      rotation?: number
    ): this
    addPage(): this
    save(filename?: string): void
    output(type: "arraybuffer"): ArrayBuffer
    output(type?: string): unknown
  }

  export default jsPDF
}
