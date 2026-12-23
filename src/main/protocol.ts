import { keycodes, type Input, type Point } from "../shared/model";
export class ScrcpyStream {
  private buf = Buffer.alloc(0);
  private header = true;
  private config = Buffer.alloc(0);
  constructor(
    private size: (w: number, h: number) => void,
    private frame: (data: Buffer, key: boolean) => void,
  ) {}
  feed(chunk: Buffer) {
    this.buf = Buffer.concat([this.buf, chunk]);
    if (this.header) {
      if (this.buf.length < 4) return;
      if (this.buf.toString("ascii", 0, 4) !== "h264")
        throw Error("Unsupported codec");
      this.header = false;
      this.buf = this.buf.subarray(4);
    }
    while (this.buf.length >= 12) {
      const flags = this.buf[0],
        len = this.buf.readUInt32BE(8);
      if (flags & 128) {
        const w = this.buf.readUInt32BE(4);
        if (!w || !len || w > 8192 || len > 8192) throw Error("Bad dimensions");
        this.config = Buffer.alloc(0);
        this.size(w, len);
        this.buf = this.buf.subarray(12);
        continue;
      }
      if (len > 16000000) throw Error("Oversized frame");
      if (this.buf.length < 12 + len) return;
      const bytes = this.buf.subarray(12, 12 + len);
      this.buf = this.buf.subarray(12 + len);
      if (flags & 64) {
        this.config = Buffer.from(bytes);
        continue;
      }
      const key = !!(flags & 32);
      this.frame(key ? Buffer.concat([this.config, bytes]) : bytes, key);
    }
  }
}
export class AndroidControl {
  private held?: Point;
  private w = 0;
  private h = 0;
  constructor(private send: (data: Buffer) => void) {}
  resize(w: number, h: number) {
    this.input({ type: "release" });
    this.w = w;
    this.h = h;
  }
  input(i: Input) {
    if (!this.w) return;
    if (i.type === "release") {
      if (this.held) this.input({ ...this.held, type: "up" });
      return;
    }
    if (i.type === "rotate") {
      this.send(Buffer.from([11]));
      return;
    }
    if (i.type === "key") {
      if (Object.hasOwn(keycodes, i.key)) {
        const buf = Buffer.alloc(28);
        buf[15] = 1;
        for (const o of [2, 16])
          buf.writeUInt32BE(keycodes[i.key as keyof typeof keycodes], o);
        this.send(buf);
      } else {
        const bytes = Buffer.from(i.key);
        const buf = Buffer.alloc(5);
        buf[0] = 1;
        buf.writeUInt32BE(bytes.length, 1);
        this.send(Buffer.concat([buf, bytes]));
      }
      return;
    }
    if (!("x" in i)) return;
    const scroll = i.type === "scroll",
      buf = Buffer.alloc(scroll ? 21 : 32),
      off = scroll ? 1 : 10;
    buf[0] = scroll ? 3 : 2;
    buf.writeUInt32BE(Math.round(i.x * (this.w - 1)), off);
    buf.writeUInt32BE(Math.round(i.y * (this.h - 1)), off + 4);
    buf.writeUInt16BE(this.w, off + 8);
    buf.writeUInt16BE(this.h, off + 10);
    if (scroll) {
      buf.writeInt16BE(
        Math.max(-32768, Math.min(32767, Math.round(i.wheel! * 2048))),
        15,
      );
    } else {
      if (i.type === "down") {
        if (this.held) this.input({ type: "release" });
      } else if (!this.held) return;
      this.held = i.type === "up" ? undefined : { x: i.x, y: i.y };
      buf[1] = i.type === "down" ? 0 : i.type === "up" ? 1 : 2;
      buf.writeBigInt64BE(-2n, 2);
      buf.writeUInt16BE(this.held ? 65535 : 0, 22);
    }
    this.send(buf);
  }
}
