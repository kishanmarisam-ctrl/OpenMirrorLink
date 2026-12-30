import type { Resource } from "./resources";

export type Mode =
  "Disconnected" | "Mirroring" | "Pointer Control" | "Direct Control";
export type Quality = keyof typeof presets;
export const presets = {
  creator: [960, 24, 2000000],
  balanced: [1600, 45, 6000000],
  high: [1920, 60, 10000000],
  economy: [1024, 30, 3000000],
};
export type Device = { id: string; name: string; state: string };
export type Status = {
  id: string;
  generation: number;
  mode: Mode;
  detail: string;
  pin?: string;
  request?: number;
};
export type Frame = {
  id: string;
  generation: number;
  bytes: Uint8Array;
  key: boolean;
  time: number;
};
export type Point = { x: number; y: number };
export const keycodes = {
  Home: 3,
  Back: 4,
  Recent: 187,
  Enter: 66,
  Backspace: 67,
  Delete: 112,
  Tab: 61,
  Escape: 111,
  ArrowLeft: 21,
  ArrowRight: 22,
  ArrowUp: 19,
  ArrowDown: 20,
};
export type Input =
  | ({ type: "down" | "up" | "move" | "scroll"; wheel?: number } & Point)
  | { type: "key"; key: string }
  | { type: "rotate" | "release" };
export type Calibration = { x: number; y: number };
export type Bridge = { id: string; label: string };
export type Network = { name: string; address: string };
export type API = {
  castResponse(generation: number, request: number, allow: boolean): void;
  networks(): Promise<Network[]>;
  diagnostics(): Promise<string[]>;
  openResource(id: Resource): Promise<void>;
  list(): Promise<Device[]>;
  connect(address: string, code?: string): Promise<string>;
  start(id: string, q: Quality, adapter?: string): Promise<void>;
  stop(id: string): Promise<void>;
  select(id: string): void;
  input(id: string, generation: number, i: Input): void;
  status(cb: (s: Status) => void): () => void;
  frame(cb: (f: Frame) => void): () => void;
  bridges(): Promise<Bridge[]>;
  bridge(id: string, scale: Calibration): Promise<void>;
  save(ext: "png" | "webm", bytes: Uint8Array): Promise<string>;
};
declare global {
  interface Window {
    mirror: API;
  }
}
export function validInput(v: Input) {
  if (!v || typeof v !== "object") return false;
  switch (v.type) {
    case "rotate":
    case "release":
      return true;
    case "key":
      return (
        typeof v.key === "string" &&
        (Object.hasOwn(keycodes, v.key) ||
          (Array.from(v.key).length === 1 &&
            v.key.codePointAt(0)! >= 32 &&
            v.key !== String.fromCharCode(127)))
      );
    case "scroll":
      if (!Number.isFinite(v.wheel) || Math.abs(v.wheel!) > 16) return false;
    // falls through
    case "down":
    case "up":
    case "move":
      return [v.x, v.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1);
    default:
      return false;
  }
}
export function mapPoint(
  px: number,
  py: number,
  box: Pick<DOMRect, "left" | "top" | "width" | "height">,
  width: number,
  height: number,
  rotation = 0,
  drag = false,
  fill = false,
): Point | null {
  if (Math.min(width, height, box.width, box.height) <= 0) return null;
  if (rotation % 2) [width, height] = [height, width];
  const scale = (fill ? Math.max : Math.min)(
    box.width / width,
    box.height / height,
  );
  const x = (px - box.left - box.width / 2) / (width * scale) + 0.5,
    y = (py - box.top - box.height / 2) / (height * scale) + 0.5;
  if (!drag && (x < 0 || x > 1 || y < 0 || y > 1)) return null;
  const [a, b] = [
    [x, y],
    [y, 1 - x],
    [1 - x, 1 - y],
    [1 - y, x],
  ][rotation % 4];
  return { x: Math.min(1, Math.max(0, a)), y: Math.min(1, Math.max(0, b)) };
}
