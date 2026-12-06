"use client";

import { useSyncExternalStore } from "react";

// Watches a CSS media query (always false on the server)
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

// Phone layout: under 640px (Tailwind sm)
export function useIsMobile() {
  return useMediaQuery("(max-width: 639px)");
}

// True after the component mounts in the browser
export function useMounted() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
