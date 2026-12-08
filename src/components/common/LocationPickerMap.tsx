"use client";

import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { toast } from "sonner";
import { resolveCurrentClientLocation } from "@/lib/client-geolocation";

export interface GeocodeSuggestion {
  display_name: string;
  formatted_address: string;
  latitude: string;
  longitude: string;
  postcode: string;
  country_name: string;
  state_name: string;
  city_name: string;
  country_id: number | null;
  state_id: number | null;
  city_id: number | null;
}

export interface LocationPatch {
  address?: string;
  latitude?: string;
  longitude?: string;
  pincode?: string;
  country_id?: number | null;
  state_id?: number | null;
  city_id?: number | null;
}

function extractIframeSrc(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (trimmed.includes("<iframe")) {
    const match = trimmed.match(/src=["']([^"']+)["']/i);
    if (match?.[1]) return match[1].trim();
  }
  return trimmed;
}

export function buildLocationQuery(
  rawAddress: string,
  cityName: string,
  stateName: string,
  countryName: string
): string {
  const clean = extractIframeSrc(rawAddress);
  if (!clean) {
    return [cityName, stateName, countryName].filter(Boolean).join(", ") || "Lagos, Nigeria";
  }
  if (/^https?:\/\//i.test(clean)) return clean;

  const lower = clean.toLowerCase();
  if (countryName && lower.includes(countryName.toLowerCase())) {
    return clean;
  }
  const extraParts = [cityName, stateName, countryName].filter(
    (part) => Boolean(part) && !lower.includes(part.toLowerCase())
  );
  return extraParts.length > 0 ? `${clean}, ${extraParts.join(", ")}` : clean;
}

export function resolveGoogleEmbedMapUrl(opts: {
  address?: string;
  latitude?: string | number | null;
  longitude?: string | number | null;
  cityName?: string;
  stateName?: string;
  countryName?: string;
  zoom?: number;
  preferExactCoords?: boolean;
}): { embedUrl: string; externalUrl: string; queryLabel: string } {
  const raw = extractIframeSrc(String(opts.address || ""));
  const parsedLat = Number(opts.latitude);
  const parsedLng = Number(opts.longitude);
  const hasCoords =
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    (Math.abs(parsedLat) > 0.001 || Math.abs(parsedLng) > 0.001);

  if (raw && /^https?:\/\//i.test(raw)) {
    const isEmbed = raw.includes("/maps/embed") || raw.includes("output=embed");
    const embedUrl = isEmbed
      ? raw
      : `https://maps.google.com/maps?q=${encodeURIComponent(raw)}&t=&z=${opts.zoom || 15}&ie=UTF8&iwloc=&output=embed`;
    return {
      embedUrl,
      externalUrl: raw,
      queryLabel: raw,
    };
  }

  const regionParts = [opts.cityName || "", opts.stateName || "", opts.countryName || ""].filter(Boolean);
  const hasText = raw.trim().length > 0;
  const fullQuery = hasText
    ? buildLocationQuery(raw, opts.cityName || "", opts.stateName || "", opts.countryName || "")
    : hasCoords
    ? `${parsedLat},${parsedLng}`
    : regionParts.join(", ") || "Lagos, Nigeria";

  const useExactCoords = Boolean(opts.preferExactCoords && hasCoords);
  const mapQuery = useExactCoords ? `${parsedLat},${parsedLng}` : fullQuery;
  const zoom = opts.zoom || (useExactCoords ? 16 : hasText || hasCoords ? 15 : regionParts.length > 0 ? 12 : 11);
  const embedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&t=&z=${zoom}&ie=UTF8&iwloc=&output=embed`;
  const externalQuery = useExactCoords || (!hasText && hasCoords) ? `${parsedLat},${parsedLng}` : fullQuery;
  const externalUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(externalQuery)}`;

  return {
    embedUrl,
    externalUrl,
    queryLabel: hasText ? fullQuery : regionParts.join(", ") || fullQuery,
  };
}

export function LocationPickerMap({
  address = "",
  latitude,
  longitude,
  countryName = "Nigeria",
  stateName = "",
  cityName = "",
  readOnly = false,
  preferExactCoords = false,
  height = 240,
  label = "Address & Map Location",
  required = false,
  placeholder = "Type street address or landmark — pin resolves live on Google Map",
  onChangeLocation,
}: {
  address?: string;
  latitude?: string | number | null;
  longitude?: string | number | null;
  countryName?: string;
  stateName?: string;
  cityName?: string;
  readOnly?: boolean;
  preferExactCoords?: boolean;
  height?: number;
  label?: string;
  required?: boolean;
  placeholder?: string;
  titleLabel?: string;
  onChangeLocation?: (patch: LocationPatch) => void;
}) {
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastRegionQueryRef = useRef<string>("");
  const lastTypedRef = useRef<string>(address);

  const parsedLat = Number(latitude);
  const parsedLng = Number(longitude);
  const hasCoords =
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    (Math.abs(parsedLat) > 0.001 || Math.abs(parsedLng) > 0.001);

  const [debouncedAddress, setDebouncedAddress] = useState(address);
  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [resolvedCaption, setResolvedCaption] = useState<string>("");
  const [preferGpsCoordsPin, setPreferGpsCoordsPin] = useState<boolean>(false);
  const [mapLoaded, setMapLoaded] = useState<boolean>(false);
  const [darkFilterEnabled, setDarkFilterEnabled] = useState<boolean>(true);

  const onChangeRef = useRef(onChangeLocation);
  useEffect(() => {
    onChangeRef.current = onChangeLocation;
  }, [onChangeLocation]);

  // Sync iframe cleanly only on external changes (opening modal, editing a row, GPS resolve), avoiding keystroke reloads
  useEffect(() => {
    if (address !== lastTypedRef.current) {
      lastTypedRef.current = address;
      setDebouncedAddress(address);
      setPreferGpsCoordsPin(false);
    }
  }, [address]);

  const runAddressGeocode = useCallback(
    async (queryText: string, syncCoords = true, overwriteAddress = false) => {
      const cleanedRaw = extractIframeSrc(queryText);
      if (cleanedRaw.length < 3 || /^https?:\/\//i.test(cleanedRaw)) {
        setSuggestions([]);
        return;
      }
      const fullQ = buildLocationQuery(cleanedRaw, cityName, stateName, countryName);
      setDebouncedAddress(cleanedRaw);

      setSearching(true);
      try {
        const res = await fetch(`/api/location/geocode?mode=search&q=${encodeURIComponent(fullQ)}`);
        const d = await res.json();
        const list: GeocodeSuggestion[] = Array.isArray(d.results) ? d.results : [];
        setSuggestions(list);
        if (list.length > 0 && syncCoords) {
          const top = list[0];
          const lt = Number(top.latitude);
          const lg = Number(top.longitude);
          if (Number.isFinite(lt) && Number.isFinite(lg)) {
            setResolvedCaption(
              [top.city_name, top.state_name, top.country_name].filter(Boolean).join(", ") || top.display_name
            );
            onChangeRef.current?.({
              ...(overwriteAddress ? { address: top.formatted_address } : {}),
              latitude: top.latitude,
              longitude: top.longitude,
              ...(top.postcode ? { pincode: top.postcode } : {}),
              ...(top.country_id ? { country_id: top.country_id } : {}),
              ...(top.state_id ? { state_id: top.state_id } : {}),
              ...(top.city_id ? { city_id: top.city_id } : {}),
            });
          }
        }
      } finally {
        setSearching(false);
      }
    },
    [cityName, stateName, countryName]
  );

  // Sync map focus cleanly when Country / State / City changes and no custom address was entered yet
  useEffect(() => {
    if (readOnly) return;
    const regionStr = [cityName, stateName, countryName].filter(Boolean).join(", ");
    if (!regionStr || regionStr === lastRegionQueryRef.current) return;
    lastRegionQueryRef.current = regionStr;
    if (!hasCoords && !address.trim() && (cityName || stateName)) {
      runAddressGeocode(regionStr, true, false);
    }
  }, [cityName, stateName, countryName, hasCoords, address, readOnly, runAddressGeocode]);

  // Live resolve while typing (debounced so the Google Map iframe updates cleanly once the user pauses)
  const handleAddressInput = (nextVal: string) => {
    const cleanPasted = nextVal.includes("<iframe") ? extractIframeSrc(nextVal) : nextVal;
    lastTypedRef.current = cleanPasted;
    setPreferGpsCoordsPin(false);
    onChangeLocation?.({ address: cleanPasted });
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (cleanPasted.trim().length >= 3) {
      setShowDropdown(!/^https?:\/\//i.test(cleanPasted.trim()));
      debounceRef.current = setTimeout(() => {
        setDebouncedAddress(cleanPasted);
        if (!/^https?:\/\//i.test(cleanPasted.trim())) {
          runAddressGeocode(cleanPasted, true, false);
        } else {
          setSuggestions([]);
          setShowDropdown(false);
        }
      }, 650);
    } else {
      setDebouncedAddress(cleanPasted);
      setSuggestions([]);
      setShowDropdown(false);
    }
  };

  const handleSelectSuggestion = (item: GeocodeSuggestion) => {
    const resolvedText = item.formatted_address || item.display_name;
    lastTypedRef.current = resolvedText;
    setShowDropdown(false);
    setSuggestions([]);
    setDebouncedAddress(resolvedText);
    setResolvedCaption(
      [item.city_name, item.state_name, item.country_name].filter(Boolean).join(", ") || resolvedText
    );
    onChangeLocation?.({
      address: resolvedText,
      latitude: item.latitude,
      longitude: item.longitude,
      ...(item.postcode ? { pincode: item.postcode } : {}),
      ...(item.country_id ? { country_id: item.country_id } : {}),
      ...(item.state_id ? { state_id: item.state_id } : {}),
      ...(item.city_id ? { city_id: item.city_id } : {}),
    });
  };

  const handleLocateMe = async () => {
    setLocating(true);
    try {
      const loc = await resolveCurrentClientLocation();
      if (!loc.ok || loc.latitude === undefined || loc.longitude === undefined) {
        toast.error(loc.message || "Could not detect your location. Please type your address below.");
        return;
      }

      const resolvedAddr =
        (loc.formatted_address || "").trim() ||
        [loc.city_name, loc.state_name, loc.country_name].filter(Boolean).join(", ") ||
        `${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}`;

      setShowDropdown(false);
      setSuggestions([]);
      lastTypedRef.current = resolvedAddr;
      setDebouncedAddress(resolvedAddr);
      setPreferGpsCoordsPin(true);
      setResolvedCaption(
        [loc.city_name, loc.state_name, loc.country_name].filter(Boolean).join(", ") || resolvedAddr
      );
      onChangeRef.current?.({
        address: resolvedAddr,
        latitude: loc.latitude.toFixed(6),
        longitude: loc.longitude.toFixed(6),
        ...(loc.postcode ? { pincode: loc.postcode } : {}),
        ...(loc.country_id ? { country_id: loc.country_id } : {}),
        ...(loc.state_id ? { state_id: loc.state_id } : {}),
        ...(loc.city_id ? { city_id: loc.city_id } : {}),
      });
      toast.success(`Location populated: ${resolvedAddr}`);
    } finally {
      setLocating(false);
    }
  };

  const { embedUrl, externalUrl } = useMemo(
    () =>
      resolveGoogleEmbedMapUrl({
        address: readOnly ? address : debouncedAddress,
        latitude,
        longitude,
        cityName,
        stateName,
        countryName,
        zoom: preferExactCoords || preferGpsCoordsPin ? 16 : readOnly ? 15 : undefined,
        preferExactCoords: preferExactCoords || preferGpsCoordsPin,
      }),
    [readOnly, preferExactCoords, preferGpsCoordsPin, address, debouncedAddress, latitude, longitude, cityName, stateName, countryName]
  );

  useEffect(() => {
    setMapLoaded(false);
    const timer = window.setTimeout(() => setMapLoaded(true), 2200);
    return () => window.clearTimeout(timer);
  }, [embedUrl]);

  const viewportClass = `kivi-map-viewport location-map${darkFilterEnabled ? " kivi-map-viewport--themed" : ""}`;

  if (readOnly) {
    return (
      <div className="kivi-map-shell">
        <div className={viewportClass}>
          {!mapLoaded && (
            <div className="kivi-map-loader" style={{ height }}>
              <i className="ph ph-map-pin-line text-primary" style={{ fontSize: 26 }} />
              <span className="small fw-medium">Loading interactive map...</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setDarkFilterEnabled((v) => !v)}
            className="kivi-map-mode-pill"
            title={darkFilterEnabled ? "Switch map tiles to standard colors" : "Sync map tiles with Dark Mode"}
            aria-label={darkFilterEnabled ? "Switch map tiles to standard colors" : "Sync map tiles with Dark Mode"}
          >
            <i className={`ph ${darkFilterEnabled ? "ph-sun" : "ph-moon"} text-primary`} />
            <span>{darkFilterEnabled ? "Standard Map" : "Dark Map"}</span>
          </button>
          <iframe
            key={embedUrl}
            title="Location Map"
            src={embedUrl}
            style={{ border: 0, height }}
            onLoad={() => setMapLoaded(true)}
            allow="geolocation *"
            allowFullScreen
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
        <div className="kivi-map-toolbar">
          <div className="d-flex align-items-center gap-2 min-w-0 flex-grow-1">
            <span
              className="d-inline-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
              style={{
                width: 26,
                height: 26,
                backgroundColor: "rgba(86, 112, 204, 0.12)",
                color: "var(--kivi-primary, #5670cc)",
              }}
            >
              <i className="ph-fill ph-map-pin" style={{ fontSize: 13 }} />
            </span>
            <span className="text-truncate fw-medium">
              {address || [cityName, stateName, countryName].filter(Boolean).join(", ") || "Clinic Location"}
            </span>
          </div>
          <a
            href={externalUrl}
            target="_blank"
            rel="noreferrer"
            className="btn btn-sm btn-primary-subtle py-1 px-3 rounded-pill d-inline-flex align-items-center gap-1 flex-shrink-0 fw-semibold"
          >
            <i className="ph ph-navigation-arrow" />
            Directions
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="d-flex flex-column gap-2 position-relative">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <label className="form-label small fw-semibold mb-0">
          {label} {required && <span className="text-danger">*</span>}
        </label>
        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const target = address || [cityName, stateName, countryName].filter(Boolean).join(", ");
              setDebouncedAddress(address);
              setShowDropdown(false);
              runAddressGeocode(target, true, false);
            }}
            disabled={searching}
            className="btn btn-sm btn-outline-primary py-0 px-2"
            title="Locate entered address on Google Map"
          >
            <i className="ph ph-magnifying-glass me-1" />
            {searching ? "Locating..." : "Pin Address"}
          </button>
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locating}
            className="btn btn-sm btn-primary-subtle py-0 px-2"
            title="Use current device GPS location"
          >
            <i className="ph ph-crosshair me-1" />
            {locating ? "Locating..." : "Use My Location"}
          </button>
        </div>
      </div>

      <div className="position-relative">
        <input
          type="text"
          className="form-control"
          required={required}
          placeholder={placeholder}
          value={address}
          onChange={(e) => handleAddressInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              setDebouncedAddress(address);
              setShowDropdown(false);
              runAddressGeocode(address, true, false);
            }
          }}
          onFocus={() => suggestions.length > 0 && setShowDropdown(true)}
        />
        {showDropdown && suggestions.length > 0 && (
          <div
            className="position-absolute start-0 end-0 mt-1 rounded-3 border bg-body shadow-lg overflow-hidden"
            style={{ zIndex: 1095, maxHeight: 210, overflowY: "auto" }}
          >
            {suggestions.map((s, idx) => (
              <button
                key={`${s.latitude}-${s.longitude}-${idx}`}
                type="button"
                className="w-100 text-start px-3 py-2 border-0 border-bottom bg-transparent text-body d-flex align-items-start gap-2 small kivi-suggest-item"
                onClick={() => handleSelectSuggestion(s)}
              >
                <i className="ph ph-map-pin text-primary mt-1 flex-shrink-0" />
                <span className="lh-sm">{s.display_name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="kivi-map-shell position-relative">
        <div className={viewportClass}>
          {!mapLoaded && (
            <div className="kivi-map-loader" style={{ height }}>
              <i className="ph ph-map-pin-line text-primary" style={{ fontSize: 24 }} />
              <span className="small fw-medium">Loading live map preview...</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setDarkFilterEnabled((v) => !v)}
            className="kivi-map-mode-pill"
            title={darkFilterEnabled ? "Switch map tiles to standard colors" : "Sync map tiles with Dark Mode"}
            aria-label={darkFilterEnabled ? "Switch map tiles to standard colors" : "Sync map tiles with Dark Mode"}
          >
            <i className={`ph ${darkFilterEnabled ? "ph-sun" : "ph-moon"} text-primary`} />
            <span>{darkFilterEnabled ? "Standard Map" : "Dark Map"}</span>
          </button>
          <iframe
            key={embedUrl}
            title="Google Location Map Preview"
            src={embedUrl}
            style={{ border: 0, height }}
            onLoad={() => setMapLoaded(true)}
            allow="geolocation *"
            allowFullScreen
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
        <div className="kivi-map-toolbar py-2">
          <span className={hasCoords || debouncedAddress.trim() ? "text-success fw-medium" : "text-muted"}>
            <i className={`ph ${hasCoords || debouncedAddress.trim() ? "ph-check-circle" : "ph-map-pin"} me-1`} />
            {resolvedCaption
              ? `Resolved on map: ${resolvedCaption}`
              : debouncedAddress.trim()
              ? "Showing live location on Google Map"
              : "Type your street/city address or paste Google Maps URL to update map live"}
          </span>
          <a
            href={externalUrl}
            target="_blank"
            rel="noreferrer"
            className="text-primary text-decoration-none fw-semibold flex-shrink-0"
            style={{ fontSize: "0.75rem" }}
          >
            Open in Google Maps <i className="ph ph-arrow-square-out align-middle ms-1" />
          </a>
        </div>
      </div>
    </div>
  );
}
