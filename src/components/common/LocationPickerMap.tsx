"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { toast } from "sonner";
import "leaflet/dist/leaflet.css";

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

const DEFAULT_LAT = 6.5244; // Lagos, Nigeria
const DEFAULT_LNG = 3.3792;

export function LocationPickerMap({
  address = "",
  latitude,
  longitude,
  countryName = "Nigeria",
  stateName = "",
  cityName = "",
  readOnly = false,
  height = 230,
  label = "Address & Map Location",
  required = false,
  placeholder = "Type street address or landmark — pin resolves on map automatically",
  titleLabel,
  onChangeLocation,
}: {
  address?: string;
  latitude?: string | number | null;
  longitude?: string | number | null;
  countryName?: string;
  stateName?: string;
  cityName?: string;
  readOnly?: boolean;
  height?: number;
  label?: string;
  required?: boolean;
  placeholder?: string;
  titleLabel?: string;
  onChangeLocation?: (patch: LocationPatch) => void;
}) {
  const mapElRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const markerRef = useRef<any>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastRegionQueryRef = useRef<string>("");

  const parsedLat = Number(latitude);
  const parsedLng = Number(longitude);
  const hasCoords =
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    (Math.abs(parsedLat) > 0.001 || Math.abs(parsedLng) > 0.001);

  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [resolvedCaption, setResolvedCaption] = useState<string>("");

  const onChangeRef = useRef(onChangeLocation);
  useEffect(() => {
    onChangeRef.current = onChangeLocation;
  }, [onChangeLocation]);

  const placePin = useCallback((lat: number, lng: number, zoom = 15) => {
    if (!mapRef.current) return;
    mapRef.current.setView([lat, lng], zoom, { animate: true });
    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
    }
  }, []);

  const reverseResolve = useCallback(
    async (lat: number, lng: number, updateAddressText = true) => {
      try {
        const res = await fetch(`/api/location/geocode?mode=reverse&lat=${lat}&lng=${lng}`);
        const d = await res.json();
        if (d.status && d.result) {
          const item = d.result as GeocodeSuggestion;
          setResolvedCaption(
            [item.city_name, item.state_name, item.country_name].filter(Boolean).join(", ") || item.formatted_address
          );
          onChangeRef.current?.({
            ...(updateAddressText && item.formatted_address ? { address: item.formatted_address } : {}),
            latitude: item.latitude,
            longitude: item.longitude,
            ...(item.postcode ? { pincode: item.postcode } : {}),
            ...(item.country_id ? { country_id: item.country_id } : {}),
            ...(item.state_id ? { state_id: item.state_id } : {}),
            ...(item.city_id ? { city_id: item.city_id } : {}),
          });
        } else {
          onChangeRef.current?.({
            latitude: lat.toFixed(6),
            longitude: lng.toFixed(6),
          });
        }
      } catch {
        onChangeRef.current?.({
          latitude: lat.toFixed(6),
          longitude: lng.toFixed(6),
        });
      }
    },
    []
  );

  // Initialize Leaflet map client-side cleanly
  useEffect(() => {
    let active = true;
    const el = mapElRef.current;
    if (!el) return;

    (async () => {
      const L = (await import("leaflet")).default;
      if (!active || !el) return;

      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }

      const initLat = hasCoords ? parsedLat : DEFAULT_LAT;
      const initLng = hasCoords ? parsedLng : DEFAULT_LNG;

      const map = L.map(el, {
        center: [initLat, initLng],
        zoom: hasCoords ? 15 : 11,
        zoomControl: true,
        scrollWheelZoom: false,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap",
        maxZoom: 19,
      }).addTo(map);

      const pinIcon = L.divIcon({
        className: "medicsonline-map-pin",
        html: `<div style="width:30px;height:30px;border-radius:50% 50% 50% 0;background:#5670CC;border:3px solid #ffffff;transform:rotate(-45deg);box-shadow:0 4px 12px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:50%;background:#ffffff;transform:rotate(45deg);"></div></div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 30],
        popupAnchor: [0, -30],
      });

      const marker = L.marker([initLat, initLng], {
        icon: pinIcon,
        draggable: !readOnly,
      }).addTo(map);

      if (titleLabel && readOnly) {
        marker.bindPopup(`<strong>${titleLabel}</strong>${address ? `<br/><small>${address}</small>` : ""}`).openPopup();
      }

      if (!readOnly) {
        marker.on("dragend", () => {
          const pos = marker.getLatLng();
          reverseResolve(pos.lat, pos.lng, true);
        });
        map.on("click", (ev: { latlng: { lat: number; lng: number } }) => {
          marker.setLatLng(ev.latlng);
          reverseResolve(ev.latlng.lat, ev.latlng.lng, true);
        });
      }

      mapRef.current = map;
      markerRef.current = marker;

      setTimeout(() => {
        if (active && mapRef.current) mapRef.current.invalidateSize();
      }, 220);
    })();

    return () => {
      active = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
    // Re-init only when readOnly toggles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly]);

  // Keep map pin synced if external props lat/lng change (e.g. switching Edit row)
  useEffect(() => {
    if (hasCoords && mapRef.current && markerRef.current) {
      placePin(parsedLat, parsedLng, 15);
    }
  }, [hasCoords, parsedLat, parsedLng, placePin]);

  const runAddressGeocode = useCallback(
    async (queryText: string, autoPinFirst = false, overwriteAddress = false) => {
      const clean = queryText.trim();
      if (clean.length < 3) {
        setSuggestions([]);
        return;
      }
      const regionSuffix = [cityName, stateName, countryName].filter(Boolean).join(", ");
      const fullQ =
        regionSuffix && !clean.toLowerCase().includes((cityName || stateName || countryName || "nigeria").toLowerCase())
          ? `${clean}, ${regionSuffix}`
          : clean;

      setSearching(true);
      try {
        const res = await fetch(`/api/location/geocode?mode=search&q=${encodeURIComponent(fullQ)}`);
        const d = await res.json();
        const list: GeocodeSuggestion[] = Array.isArray(d.results) ? d.results : [];
        setSuggestions(list);
        if (list.length > 0 && autoPinFirst) {
          const top = list[0];
          const lt = Number(top.latitude);
          const lg = Number(top.longitude);
          if (Number.isFinite(lt) && Number.isFinite(lg)) {
            placePin(lt, lg, 15);
            setResolvedCaption([top.city_name, top.state_name, top.country_name].filter(Boolean).join(", ") || top.display_name);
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
    [cityName, stateName, countryName, placePin]
  );

  // If user selects City / State / Country and no coordinates exist yet, automatically center map on that city/state
  useEffect(() => {
    if (readOnly) return;
    const regionStr = [cityName, stateName, countryName].filter(Boolean).join(", ");
    if (!regionStr || regionStr === lastRegionQueryRef.current) return;
    lastRegionQueryRef.current = regionStr;
    if (!hasCoords && (cityName || stateName)) {
      runAddressGeocode(regionStr, true, false);
    }
  }, [cityName, stateName, countryName, hasCoords, readOnly, runAddressGeocode]);

  // Live resolve while typing address (debounce 650ms)
  const handleAddressInput = (nextVal: string) => {
    onChangeLocation?.({ address: nextVal });
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (nextVal.trim().length >= 3) {
      setShowDropdown(true);
      debounceRef.current = setTimeout(() => {
        runAddressGeocode(nextVal, true, false);
      }, 650);
    } else {
      setSuggestions([]);
      setShowDropdown(false);
    }
  };

  const handleSelectSuggestion = (item: GeocodeSuggestion) => {
    setShowDropdown(false);
    setSuggestions([]);
    const lt = Number(item.latitude);
    const lg = Number(item.longitude);
    if (Number.isFinite(lt) && Number.isFinite(lg)) {
      placePin(lt, lg, 15);
    }
    setResolvedCaption(
      [item.city_name, item.state_name, item.country_name].filter(Boolean).join(", ") || item.formatted_address
    );
    onChangeLocation?.({
      address: item.formatted_address || item.display_name,
      latitude: item.latitude,
      longitude: item.longitude,
      ...(item.postcode ? { pincode: item.postcode } : {}),
      ...(item.country_id ? { country_id: item.country_id } : {}),
      ...(item.state_id ? { state_id: item.state_id } : {}),
      ...(item.city_id ? { city_id: item.city_id } : {}),
    });
  };

  const handleLocateMe = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.error("Browser geolocation is unavailable.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lt = pos.coords.latitude;
        const lg = pos.coords.longitude;
        placePin(lt, lg, 16);
        await reverseResolve(lt, lg, true);
        setLocating(false);
        toast.success("Location pinned from GPS.");
      },
      () => {
        setLocating(false);
        toast.error("Could not access GPS location. You can type an address or click the map directly.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  if (readOnly) {
    return (
      <div className="rounded-3 border overflow-hidden bg-body">
        <div ref={mapElRef} className="medicsonline-leaflet-canvas" style={{ height, width: "100%" }} />
        <div className="px-3 py-2 d-flex flex-wrap align-items-center justify-content-between gap-2 bg-body-tertiary border-top small">
          <span className="text-muted text-truncate">
            <i className="ph ph-map-pin-line text-primary me-1" />
            {address || [cityName, stateName, countryName].filter(Boolean).join(", ") || "Clinic Pin"}
          </span>
          {hasCoords && (
            <a
              href={`https://www.google.com/maps?q=${parsedLat},${parsedLng}`}
              target="_blank"
              rel="noreferrer"
              className="btn btn-sm btn-outline-primary py-0 px-2"
            >
              <i className="ph ph-navigation-arrow me-1" />
              Directions
            </a>
          )}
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
            onClick={() => runAddressGeocode(address || [cityName, stateName, countryName].filter(Boolean).join(", "), true, false)}
            disabled={searching}
            className="btn btn-sm btn-outline-primary py-0 px-2"
            title="Find entered address on map"
          >
            <i className="ph ph-magnifying-glass me-1" />
            {searching ? "Resolving..." : "Pin Address"}
          </button>
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locating}
            className="btn btn-sm btn-primary-subtle py-0 px-2"
            title="Use current device location"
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
                className="w-100 text-start px-3 py-2 border-0 border-bottom bg-body text-body d-flex align-items-start gap-2 small hover-bg-light"
                onClick={() => handleSelectSuggestion(s)}
              >
                <i className="ph ph-map-pin text-primary mt-1 flex-shrink-0" />
                <span className="lh-sm">{s.display_name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-3 border overflow-hidden bg-body-tertiary position-relative">
        <div ref={mapElRef} className="medicsonline-leaflet-canvas" style={{ height, width: "100%" }} />
        <div className="px-3 py-1 bg-body-tertiary border-top d-flex flex-wrap align-items-center justify-content-between gap-2 small">
          <span className={hasCoords ? "text-success fw-medium" : "text-muted"}>
            <i className={`ph ${hasCoords ? "ph-check-circle" : "ph-cursor-click"} me-1`} />
            {hasCoords
              ? resolvedCaption
                ? `Pinned on map: ${resolvedCaption}`
                : "Pinned on map (drag pin or click anywhere to adjust)"
              : "Type your address or click anywhere on the map to drop pin"}
          </span>
          <span className="text-muted" style={{ fontSize: "0.72rem" }}>
            Auto-syncs location coordinates
          </span>
        </div>
      </div>
    </div>
  );
}
