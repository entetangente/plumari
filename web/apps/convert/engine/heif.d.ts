declare module "libheif-js/libheif-wasm/libheif-bundle.mjs" {
  type Picture = { get_width(): number; get_height(): number; is_primary?(): boolean; display(to: { data: Uint8ClampedArray; width: number; height: number }, done: (d: { data: Uint8ClampedArray } | null) => void): void; free?(): void };
  export default function create(): { HeifDecoder: new () => { decode(b: Uint8Array): Picture[] } };
}
