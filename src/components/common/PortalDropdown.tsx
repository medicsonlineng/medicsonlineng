"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";

interface PortalDropdownProps {
  open: boolean;
  onClose: () => void;
  anchorRef: React.RefObject<HTMLElement | null>;
  width?: number;
  className?: string;
  children: React.ReactNode;
}

/**
 * Viewport-safe dropdown portaled into document.body so it:
 * 1) Never gets clipped or pushed off the right/left edge on desktop or mobile
 * 2) Escapes header stacking contexts (z-index: 2000) so links inside are ALWAYS tappable/clickable
 * 3) Closes reliably on outside click / tap or Escape without any invisible overlay blocking clicks
 */
export function PortalDropdown({
  open,
  onClose,
  anchorRef,
  width = 330,
  className = "",
  children,
}: PortalDropdownProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<React.CSSProperties>({
    position: "fixed",
    top: 68,
    right: 16,
    left: "auto",
    width,
    zIndex: 2000,
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  const updatePosition = useCallback(() => {
    if (typeof window === "undefined") return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rect = anchorRef.current?.getBoundingClientRect();
    const rawTop = rect ? rect.bottom + 8 : 66;
    const top = Math.min(Math.max(Math.round(rawTop), 52), Math.max(60, vh - 160));
    const maxHeight = Math.max(220, vh - top - 16);

    if (vw < 768) {
      setCoords({
        position: "fixed",
        top,
        left: 12,
        right: 12,
        width: "auto",
        minWidth: 0,
        maxWidth: "none",
        maxHeight,
        overflowY: "auto",
        zIndex: 2000,
      });
      return;
    }

    const panelW = Math.min(width, vw - 24);
    const rightAnchor = rect ? Math.round(vw - rect.right) : 16;
    const minRight = 16;
    const maxRight = Math.max(16, vw - panelW - 16);
    const clampedRight = Math.min(Math.max(rightAnchor, minRight), maxRight);

    setCoords({
      position: "fixed",
      top,
      right: clampedRight,
      left: "auto",
      width: panelW,
      minWidth: panelW,
      maxWidth: "calc(100vw - 24px)",
      maxHeight,
      overflowY: "auto",
      zIndex: 2000,
    });
  }, [anchorRef, width]);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const onOutsidePointer = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onClose();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("mousedown", onOutsidePointer);
    document.addEventListener("touchstart", onOutsidePointer, { passive: true });
    document.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("mousedown", onOutsidePointer);
      document.removeEventListener("touchstart", onOutsidePointer);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose, anchorRef, updatePosition]);

  if (!mounted || !open) return null;

  return createPortal(
    <div
      ref={panelRef}
      role="menu"
      className={`kivi-portal-dropdown shadow-lg ${className}`}
      style={coords}
    >
      {children}
    </div>,
    document.body
  );
}
