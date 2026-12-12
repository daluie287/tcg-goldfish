"use client";
import { useEffect } from "react";
import { withBasePath } from "@/core/base-path";

/** Registers <basePath>/sw.js in production builds only (dev HMR + SW caching don't mix). */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const register = () => navigator.serviceWorker.register(withBasePath("/sw.js")).catch(() => undefined);
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);
  return null;
}
