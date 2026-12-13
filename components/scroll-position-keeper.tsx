"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";

const STORAGE_PREFIX = "ops-scroll:";

export function ScrollPositionKeeper() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const storageKey = useMemo(
    () => `${STORAGE_PREFIX}${pathname}?${searchParams.toString()}`,
    [pathname, searchParams],
  );

  useEffect(() => {
    const rawValue = sessionStorage.getItem(storageKey);
    const savedY = rawValue ? Number(rawValue) : 0;

    if (Number.isFinite(savedY) && savedY > 0) {
      requestAnimationFrame(() => {
        const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        window.scrollTo({ top: Math.min(savedY, maxY), behavior: "instant" });
      });
    }

    let frameId = 0;
    const saveScrollPosition = () => {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() => {
        sessionStorage.setItem(storageKey, String(window.scrollY));
      });
    };

    window.addEventListener("scroll", saveScrollPosition, { passive: true });
    window.addEventListener("pagehide", saveScrollPosition);

    return () => {
      cancelAnimationFrame(frameId);
      saveScrollPosition();
      window.removeEventListener("scroll", saveScrollPosition);
      window.removeEventListener("pagehide", saveScrollPosition);
    };
  }, [storageKey]);

  return null;
}
