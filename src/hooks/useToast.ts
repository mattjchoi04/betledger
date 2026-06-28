export type ToastType = "success" | "error";

export interface ToastMsg {
  id: string;
  title: string;
  description?: string;
  type: ToastType;
}

type Listener = (t: ToastMsg) => void;
const listeners = new Set<Listener>();

export function toast(msg: Omit<ToastMsg, "id">) {
  const t: ToastMsg = { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, ...msg };
  listeners.forEach((l) => l(t));
}

export function _subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
