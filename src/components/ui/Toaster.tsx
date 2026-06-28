"use client";

import { useEffect, useState } from "react";
import * as ToastPrimitive from "@radix-ui/react-toast";
import { AnimatePresence, motion } from "framer-motion";
import { Check, AlertCircle, X, WifiOff } from "lucide-react";
import { _subscribe, type ToastMsg } from "@/hooks/useToast";
import { cn } from "@/lib/cn";

interface ToastEntry extends ToastMsg {
  dismissing?: boolean;
}

export function Toaster() {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const unsub = _subscribe((t) => setToasts((p) => [...p, t]));
    const onOffline = () => setOffline(true);
    const onOnline  = () => setOffline(false);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online",  onOnline);
    return () => {
      unsub();
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online",  onOnline);
    };
  }, []);

  function dismiss(id: string) {
    // mark dismissing → CSS exit animation plays → then unmount
    setToasts((p) => p.map((t) => (t.id === id ? { ...t, dismissing: true } : t)));
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 200);
  }

  return (
    <ToastPrimitive.Provider swipeDirection="right">
      {/* Offline banner */}
      <AnimatePresence>
        {offline && (
          <motion.div
            key="offline"
            initial={{ y: -40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -40, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed top-3 left-1/2 -translate-x-1/2 z-[200] flex items-center gap-2 px-4 py-2 rounded-sm backdrop-blur-sm border"
            style={{
              backgroundColor: "rgba(255,68,85,0.15)",
              borderColor: "rgba(255,68,85,0.35)",
            }}
          >
            <WifiOff size={11} style={{ color: "var(--loss-red)" }} />
            <span className="text-[11px] font-mono" style={{ color: "var(--loss-red)" }}>
              Offline — changes will sync when reconnected
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast items */}
      {toasts.map((t) => (
        <ToastPrimitive.Root
          key={t.id}
          open={!t.dismissing}
          onOpenChange={(open) => { if (!open) dismiss(t.id); }}
          duration={t.type === "error" ? 100_000 : 2000}
          className={cn(
            "flex items-start gap-3 p-3.5 rounded-sm border shadow-2xl",
            t.dismissing ? "toast-exit" : "toast-enter",
            "data-[swipe=move]:translate-x-[var(--radix-toast-swipe-move-x)]",
            "data-[swipe=end]:translate-x-full data-[swipe=cancel]:translate-x-0 transition-transform",
            t.type === "success" ? "border-accent-green/30" : "border-loss-red/40",
          )}
          style={{ backgroundColor: "var(--bg-surface)" }}
        >
          <div className="shrink-0 mt-px">
            {t.type === "success" ? (
              <Check size={13} style={{ color: "var(--accent-green)" }} strokeWidth={2.5} />
            ) : (
              <AlertCircle size={13} style={{ color: "var(--loss-red)" }} strokeWidth={2} />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <ToastPrimitive.Title
              className="text-[13px] font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              {t.title}
            </ToastPrimitive.Title>
            {t.description && (
              <ToastPrimitive.Description
                className="text-[11px] mt-0.5 leading-relaxed"
                style={{ color: "var(--text-muted)" }}
              >
                {t.description}
              </ToastPrimitive.Description>
            )}
          </div>

          <ToastPrimitive.Action asChild altText="Dismiss">
            <button
              onClick={() => dismiss(t.id)}
              className="shrink-0 p-0.5 transition-colors"
              style={{ color: "var(--text-muted)" }}
            >
              <X size={12} />
            </button>
          </ToastPrimitive.Action>
        </ToastPrimitive.Root>
      ))}

      <ToastPrimitive.Viewport
        className="fixed bottom-4 right-4 z-[150] flex flex-col-reverse gap-2 w-[360px] max-w-[90vw] outline-none"
      />
    </ToastPrimitive.Provider>
  );
}
