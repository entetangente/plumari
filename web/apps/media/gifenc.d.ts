declare module "gifenc" {
  type Palette = number[][];
  export function GIFEncoder(o?: { initialCapacity?: number; auto?: boolean }): {
    writeFrame(index: Uint8Array, w: number, h: number, o?: { palette?: Palette; delay?: number; repeat?: number; transparent?: boolean; transparentIndex?: number; dispose?: number; first?: boolean }): void;
    finish(): void;
    bytes(): Uint8Array<ArrayBuffer>;
  };
  export function quantize(rgba: Uint8ClampedArray | Uint8Array, max: number, o?: { format?: "rgb565" | "rgb444" | "rgba4444"; clearAlpha?: boolean; oneBitAlpha?: boolean | number }): Palette;
  export function applyPalette(rgba: Uint8ClampedArray | Uint8Array, palette: Palette, format?: "rgb565" | "rgb444" | "rgba4444"): Uint8Array;
}
