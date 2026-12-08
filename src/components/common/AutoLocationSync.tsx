"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  clearUserLocationCookie,
  readUserLocationCookie,
  resolveCurrentClientLocation,
  saveUserLocationCookie,
} from "@/lib/client-geolocation";

const AUTO_TRIED_KEY = "medics_geo_auto_tried";
const STALE_MS = 30 * 60 * 1000;

function shouldRefreshCurrentRoute(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname.startsWith("/services") ||
    pathname.startsWith("/clinics") ||
    pathname.startsWith("/search") ||
    pathname.startsWith("/doctor-details")
  );
}

/**
 * Keeps `medics_user_loc` synced with the visitor's real browser location:
 * - Restores cookie from localStorage if missing
 * - Silently updates if Geolocation permission is already granted
 * - Attempts once per session on discovery pages so Chrome/GPS can surface nearby hospitals first
 */
export function AutoLocationSync() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    let active = true;

    async function sync() {
      const hasCookie =
        typeof document !== "undefined" && /(?:^|;\s*)medics_user_loc=/.test(document.cookie);
      const cached = readUserLocationCookie();

      if (!hasCookie && cached) {
        saveUserLocationCookie(cached);
        if (active && shouldRefreshCurrentRoute(pathname)) {
          router.refresh();
        }
        return;
      }

      const isFresh = Boolean(hasCookie && cached && cached.ts && Date.now() - cached.ts < STALE_MS);
      if (isFresh) return;

      let permState: PermissionState | "unknown" = "unknown";
      try {
        if (navigator.permissions?.query) {
          const status = await navigator.permissions.query({ name: "geolocation" });
          permState = status.state;
        }
      } catch {
        permState = "unknown";
      }

      if (permState === "denied") return;

      if (permState !== "granted") {
        if (!shouldRefreshCurrentRoute(pathname)) return;
        try {
          if (window.sessionStorage?.getItem(AUTO_TRIED_KEY) === "1") return;
          window.sessionStorage?.setItem(AUTO_TRIED_KEY, "1");
        } catch {
          // ignore
        }
      }

      const loc = await resolveCurrentClientLocation();
      if (!active || !loc.ok || loc.latitude === undefined || loc.longitude === undefined) return;

      const movedEnough =
        !cached ||
        Math.abs(cached.lat - loc.latitude) > 0.008 ||
        Math.abs(cached.lng - loc.longitude) > 0.008;

      if ((!hasCookie || movedEnough) && shouldRefreshCurrentRoute(pathname)) {
        router.refresh();
      }
    }

    sync();
    return () => {
      active = false;
    };
  }, [pathname, router]);

  return null;
}

export function LocationSortButton({
  currentLabel,
  hasLocation,
}: {
  currentLabel?: string;
  hasLocation: boolean;
}) {
  const router = useRouter();
  const [locating, setLocating] = useState(false);

  const handleUseLocation = async () => {
    setLocating(true);
    try {
      const loc = await resolveCurrentClientLocation();
      if (!loc.ok || loc.latitude === undefined || loc.longitude === undefined) {
        toast.info(loc.message || "Enable location access or pick a city in Services filter.");
        return;
      }
      const label =
        (loc.formatted_address || "").trim() ||
        [loc.city_name, loc.state_name].filter(Boolean).join(", ") ||
        "Your location";
      toast.success(`Showing services near ${label} first`);
      router.refresh();
    } finally {
      setLocating(false);
    }
  };

  const handleClear = () => {
    clearUserLocationCookie();
    router.refresh();
  };

  return (
    <div className="d-inline-flex flex-wrap align-items-center gap-2 mt-2">
      <button
        type="button"
        onClick={handleUseLocation}
        disabled={locating}
        className="btn btn-sm btn-primary-subtle rounded-pill d-inline-flex align-items-center gap-1 font-size-12"
      >
        <i className={`ph ${locating ? "ph-spinner" : "ph-navigation-arrow"}`} />
        {locating
          ? "Detecting location..."
          : hasLocation && currentLabel
          ? `Nearest to ${currentLabel}`
          : "Sort by My Location"}
      </button>
      {hasLocation && (
        <button
          type="button"
          onClick={handleClear}
          className="btn btn-sm btn-link text-muted p-0 font-size-12 text-decoration-none"
          title="Reset default service order"
        >
          Reset
        </button>
      )}
    </div>
  );
}
