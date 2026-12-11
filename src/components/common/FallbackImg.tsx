"use client";

import React, { useEffect, useState } from "react";

export interface FallbackImgProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> {
  src?: string | null;
  fallback?: string;
  alt: string;
}

/**
 * Client-safe image wrapper that renders `fallback` (default `/img/default.webp`)
 * whenever `src` is empty or fails to load, usable inside Server Components.
 */
export function FallbackImg({
  src,
  fallback = "/img/default.webp",
  alt,
  onError,
  ...rest
}: FallbackImgProps) {
  const normalized =
    typeof src === "string" && src.trim() && src.trim() !== "null" && src.trim() !== "undefined"
      ? src.trim()
      : fallback;

  const [currentSrc, setCurrentSrc] = useState(normalized);

  useEffect(() => {
    setCurrentSrc(normalized);
  }, [normalized]);

  return (
    <img
      {...rest}
      src={currentSrc}
      alt={alt}
      onError={(e) => {
        if (currentSrc !== fallback) {
          setCurrentSrc(fallback);
        }
        onError?.(e);
      }}
    />
  );
}
