import { contextBridge, ipcRenderer } from "electron";
import type { API } from "../shared/model";
function listen<T>(event: string, cb: (x: T) => void) {
  const handler = (_: unknown, arg: T) => cb(arg);
  ipcRenderer.on(event, handler);
  return () => {
    ipcRenderer.removeListener(event, handler);
  };
}
const api: API = {
  castResponse: (generation, request, allow) =>
    ipcRenderer.send("cast-response", generation, request, allow),
  networks: () => ipcRenderer.invoke("networks"),
  diagnostics: () => ipcRenderer.invoke("diagnostics"),
  openResource: (id) => ipcRenderer.invoke("open-resource", id),
  list: () => ipcRenderer.invoke("list"),
  connect: (a, c) => ipcRenderer.invoke("connect", a, c),
  start: (id, q, adapter) => ipcRenderer.invoke("start", id, q, adapter),
  stop: (id) => ipcRenderer.invoke("stop", id),
  select: (id) => ipcRenderer.send("select", id),
  input: (id, g, i) => ipcRenderer.send("input", id, g, i),
  status: (cb) => listen("status", cb),
  frame: (cb) => listen("frame", cb),
  bridges: () => ipcRenderer.invoke("bridges"),
  bridge: (id, scale) => ipcRenderer.invoke("bridge", id, scale),
  save: (ext, bytes) => ipcRenderer.invoke("save", ext, bytes),
};
contextBridge.exposeInMainWorld("mirror", api);
