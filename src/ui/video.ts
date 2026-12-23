import type { Frame } from "../shared/model";
export function avcCodec(b: Uint8Array) {
  for (let n = 0; n < Math.min(1024, b.length - 6); n++) {
    if (!b[n] && !b[n + 1] && b[n + 2] === 1 && (b[n + 3] & 31) === 7)
      return (
        "avc1." +
        Array.from(b.subarray(n + 4, n + 7), (v) =>
          v.toString(16).padStart(2, "0"),
        ).join("")
      );
  }
  return "avc1.42E01F";
}
export class Player {
  private decoder?: VideoDecoder;
  private gen = -1;
  private waiting = true;
  private frames = 0;
  private start = performance.now();
  private last = 0;
  constructor(
    private canvas: HTMLCanvasElement,
    private stats: (fps: number, ms: number) => void,
    private error: (msg: string) => void,
    private changed: () => void,
  ) {}
  close() {
    if (this.decoder?.state === "configured") this.decoder.close();
    this.decoder = undefined;
    this.waiting = true;
    this.frames = 0;
  }
  private fail = () => {
    this.close();
    this.error("Video decode failed. Reconnect or lower quality.");
  };
  feed(f: Frame, crop: number) {
    if (f.generation !== this.gen) {
      this.close();
      this.gen = f.generation;
    }
    if (this.waiting && !f.key) return;
    try {
      if (!this.decoder) {
        this.decoder = new VideoDecoder({
          error: this.fail,
          output: (frame) => {
            try {
              const w = frame.displayWidth,
                h = frame.displayHeight;
              const width = crop && w > h ? Math.round(h * crop) : w;
              if (this.canvas.width !== width || this.canvas.height !== h) {
                this.canvas.width = width;
                this.canvas.height = h;
              }
              this.changed();
              this.canvas
                .getContext("2d", { alpha: false, desynchronized: true })!
                .drawImage(frame, (w - width) / 2, 0, width, h, 0, 0, width, h);
              const now = performance.now();
              if (++this.frames && now - this.start >= 900) {
                this.stats(
                  Math.round((1000 * this.frames) / (now - this.start)),
                  Math.max(0, Math.round(Date.now() - frame.timestamp / 1000)),
                );
                this.start = now;
                this.frames = 0;
              }
            } finally {
              frame.close();
            }
          },
        });
        this.decoder.configure({
          codec: avcCodec(f.bytes),
          optimizeForLatency: true,
          hardwareAcceleration: "no-preference",
        });
        this.error("");
      }
      if (this.decoder.decodeQueueSize > 12) {
        this.close();
        return;
      }
      this.waiting = false;
      this.last = Math.max(this.last + 1, f.time * 1000);
      this.decoder.decode(
        new EncodedVideoChunk({
          type: f.key ? "key" : "delta",
          timestamp: this.last,
          data: f.bytes as Uint8Array<ArrayBuffer>,
        }),
      );
    } catch {
      this.fail();
    }
  }
}
export async function save(
  blob: Blob,
  ext: "png" | "webm",
  notice: (s: string) => void,
) {
  try {
    const path = await window.mirror.save(
      ext,
      new Uint8Array(await blob.arrayBuffer()),
    );
    notice("Saved to " + path);
  } catch {
    notice("Save failed. Check disk space and folder permissions.");
  }
}
export function record(
  c: HTMLCanvasElement,
  notice: (s: string) => void,
  done: () => void,
) {
  const stream = c.captureStream(60),
    chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType: "video/webm;codecs=vp8",
    videoBitsPerSecond: 6000000,
  });
  let size = 0;
  recorder.ondataavailable = (e) => {
    chunks.push(e.data);
    size += e.data.size;
    if (size >= 240 * 1024 * 1024 && recorder.state === "recording")
      recorder.stop();
  };
  recorder.onstop = () => {
    stream.getTracks().forEach((t) => t.stop());
    done();
    void save(new Blob(chunks), "webm", notice);
  };
  recorder.start(1500);
  return recorder;
}
