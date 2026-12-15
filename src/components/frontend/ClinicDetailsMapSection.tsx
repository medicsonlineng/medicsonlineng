"use client";

import React, { useState, useMemo, useEffect } from "react";
import { toast } from "sonner";
import { LocationPickerMap, buildLocationQuery, type GeocodeSuggestion } from "@/components/common/LocationPickerMap";
import { resolveCurrentClientLocation } from "@/lib/client-geolocation";
import { persistUserGeoClient, readUserGeoClient } from "@/lib/geo-cookie";
import { calculateDistanceKm, inferClinicCoordinates } from "@/lib/location";

export function ClinicDetailsMapSection({
  clinic,
  initialUserLat,
  initialUserLng,
  initialUserAddress = "",
}: {
  clinic: {
    id: number;
    name: string;
    address?: string | null;
    city_name?: string | null;
    state_name?: string | null;
    country_name?: string | null;
    latitude?: string | number | null;
    longitude?: string | number | null;
  };
  initialUserLat?: number;
  initialUserLng?: number;
  initialUserAddress?: string;
}) {
  const [userLat, setUserLat] = useState<number | undefined>(
    initialUserLat !== undefined && Number.isFinite(initialUserLat) ? initialUserLat : undefined
  );
  const [userLng, setUserLng] = useState<number | undefined>(
    initialUserLng !== undefined && Number.isFinite(initialUserLng) ? initialUserLng : undefined
  );
  const [userAddress, setUserAddress] = useState(initialUserAddress);
  const [pinUserByCoords, setPinUserByCoords] = useState(
    Boolean(initialUserLat !== undefined && initialUserLng !== undefined && Number.isFinite(initialUserLat) && Number.isFinite(initialUserLng))
  );
  const [locating, setLocating] = useState(false);
  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [showSuggest, setShowSuggest] = useState(false);
  const [areaInput, setAreaInput] = useState(initialUserAddress);

  useEffect(() => {
    if (initialUserLat !== undefined && initialUserLng !== undefined) return;
    const saved = readUserGeoClient();
    if (!saved) return;
    setUserLat(saved.lat);
    setUserLng(saved.lng);
    if (saved.label) {
      setUserAddress(saved.label);
      setAreaInput(saved.label);
    }
    setPinUserByCoords(saved.source === "gps");
  }, [initialUserLat, initialUserLng]);

  const hasUserLoc =
    userLat !== undefined &&
    userLng !== undefined &&
    Number.isFinite(userLat) &&
    Number.isFinite(userLng);

  const clinicCoords = useMemo(() => inferClinicCoordinates(clinic), [clinic]);

  const distanceKm = useMemo(() => {
    if (!hasUserLoc || !clinicCoords || userLat === undefined || userLng === undefined) return null;
    return calculateDistanceKm(userLat, userLng, clinicCoords.lat, clinicCoords.lng);
  }, [hasUserLoc, clinicCoords, userLat, userLng]);

  const routeUrl = useMemo(() => {
    if (!hasUserLoc || userLat === undefined || userLng === undefined) return null;
    const dest =
      buildLocationQuery(
        clinic.address || "",
        clinic.city_name || "",
        clinic.state_name || "",
        clinic.country_name || "Nigeria"
      ) || (clinicCoords ? `${clinicCoords.lat},${clinicCoords.lng}` : "");
    if (!dest) return null;
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
      `${userLat},${userLng}`
    )}&destination=${encodeURIComponent(dest)}`;
  }, [hasUserLoc, userLat, userLng, clinicCoords, clinic]);

  const handleSpotMyLocation = async () => {
    setLocating(true);
    try {
      const loc = await resolveCurrentClientLocation();
      if (!loc.ok || loc.latitude === undefined || loc.longitude === undefined) {
        toast.error(loc.message || "Could not detect your location. Enter your area below.");
        return;
      }
      const resolvedAddr =
        (loc.formatted_address || "").trim() ||
        [loc.city_name, loc.state_name, loc.country_name].filter(Boolean).join(", ") ||
        `${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}`;

      setUserLat(loc.latitude);
      setUserLng(loc.longitude);
      setUserAddress(resolvedAddr);
      setAreaInput(resolvedAddr);
      setPinUserByCoords(true);
      toast.success(`Location pinned: ${resolvedAddr}`);
    } finally {
      setLocating(false);
    }
  };

  const handleAreaSearch = async (val: string) => {
    setAreaInput(val);
    if (val.trim().length < 3) {
      setSuggestions([]);
      setShowSuggest(false);
      return;
    }
    setShowSuggest(true);
    try {
      const res = await fetch(`/api/location/geocode?mode=search&q=${encodeURIComponent(val.trim())}`);
      const d = await res.json();
      setSuggestions(Array.isArray(d.results) ? d.results : []);
    } catch {
      setSuggestions([]);
    }
  };

  const applyManualLocation = (item: GeocodeSuggestion) => {
    const lt = Number(item.latitude);
    const lg = Number(item.longitude);
    if (!Number.isFinite(lt) || !Number.isFinite(lg)) return;
    const label = item.formatted_address || item.display_name;
    persistUserGeoClient({
      lat: lt,
      lng: lg,
      label,
      city: item.city_name || "",
      state: item.state_name || "",
      source: "manual",
      ts: Date.now(),
    });
    setUserLat(lt);
    setUserLng(lg);
    setUserAddress(label);
    setAreaInput(label);
    setPinUserByCoords(false);
    setShowSuggest(false);
    setSuggestions([]);
    toast.success(`Location pinned: ${label}`);
  };

  const hasClinicLocation = Boolean(
    clinic.address || clinic.city_name || clinic.state_name || clinicCoords
  );
  if (!hasClinicLocation) return null;

  return (
    <div id="clinic-details-location-map" className="section-bg rounded-4 border p-3 p-md-4 mt-5 shadow-sm">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div>
          <h5 className="fw-semibold mb-1 d-flex align-items-center gap-2">
            <i className="ph ph-map-trifold text-primary" />
            Location &amp; Directions Map
          </h5>
          <p className="text-muted font-size-13 mb-0">
            See the hospital&apos;s exact location{hasUserLoc ? " alongside your exact location" : " or spot your location for distance & directions"}.
          </p>
        </div>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <button
            type="button"
            disabled={locating}
            onClick={handleSpotMyLocation}
            className="btn btn-sm btn-secondary rounded-pill px-3 d-inline-flex align-items-center gap-1"
          >
            <i className="ph ph-crosshair" />
            {locating ? "Locating..." : hasUserLoc ? "Update My Location" : "Spot My Exact Location"}
          </button>
          {routeUrl && (
            <a
              href={routeUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-sm btn-primary-subtle rounded-pill px-3 d-inline-flex align-items-center gap-1"
            >
              <i className="ph ph-path" />
              Route From My Location
            </a>
          )}
        </div>
      </div>

      <div className="position-relative mb-3" style={{ maxWidth: 520 }}>
        <div className="input-group input-group-sm">
          <span className="input-group-text">
            <i className="ph ph-map-pin-line text-primary" />
          </span>
          <input
            type="text"
            className="form-control"
            placeholder="Or type your street or area (e.g. Victoria Island, Lekki, Ikeja)..."
            value={areaInput}
            onChange={(e) => handleAreaSearch(e.target.value)}
            onFocus={() => suggestions.length > 0 && setShowSuggest(true)}
          />
          {hasUserLoc && (
            <button
              type="button"
              onClick={() => {
                setUserLat(undefined);
                setUserLng(undefined);
                setUserAddress("");
                setAreaInput("");
              }}
              className="btn btn-outline-secondary"
              title="Clear My Location"
            >
              Clear
            </button>
          )}
        </div>
        {showSuggest && suggestions.length > 0 && (
          <div
            className="position-absolute start-0 end-0 mt-1 rounded-3 border bg-body shadow-lg overflow-hidden"
            style={{ zIndex: 1095, maxHeight: 200, overflowY: "auto" }}
          >
            {suggestions.map((s, idx) => (
              <button
                key={`${s.latitude}-${s.longitude}-${idx}`}
                type="button"
                className="w-100 text-start px-3 py-2 border-0 border-bottom bg-transparent text-body d-flex align-items-start gap-2 small kivi-suggest-item"
                onClick={() => applyManualLocation(s)}
              >
                <i className="ph ph-map-pin text-primary mt-1 flex-shrink-0" />
                <span className="lh-sm">{s.display_name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="row g-3">
        <div className={hasUserLoc ? "col-lg-6" : "col-12"}>
          <div className="kivi-map-panel">
            <div className="d-flex align-items-center justify-content-between gap-2 px-1 pb-2">
              <span className="badge bg-primary-subtle text-primary px-2 py-1 d-inline-flex align-items-center gap-1 fw-semibold">
                <i className="ph-fill ph-hospital" />
                Hospital Exact Location
              </span>
              {typeof distanceKm === "number" && (
                <span className="badge rounded-pill bg-primary-subtle text-primary fw-semibold">
                  {distanceKm.toFixed(1)} km from you
                </span>
              )}
            </div>
            <LocationPickerMap
              readOnly
              height={300}
              preferExactCoords={!clinic.address}
              address={
                clinic.address ||
                [clinic.city_name, clinic.state_name].filter(Boolean).join(", ")
              }
              latitude={clinicCoords?.lat ?? clinic.latitude}
              longitude={clinicCoords?.lng ?? clinic.longitude}
              cityName={clinic.city_name || ""}
              stateName={clinic.state_name || ""}
              countryName={clinic.country_name || "Nigeria"}
            />
          </div>
        </div>

        {hasUserLoc && userLat !== undefined && userLng !== undefined && (
          <div className="col-lg-6">
            <div className="kivi-map-panel">
              <div className="d-flex align-items-center justify-content-between gap-2 px-1 pb-2">
                <span className="badge bg-success-subtle text-success px-2 py-1 d-inline-flex align-items-center gap-1 fw-semibold">
                  <i className="ph-fill ph-crosshair" />
                  My Exact Location
                </span>
                <span className="small text-muted">Pinned Point</span>
              </div>
              <LocationPickerMap
                readOnly
                height={300}
                preferExactCoords={pinUserByCoords}
                address={userAddress || `${userLat.toFixed(5)}, ${userLng.toFixed(5)}`}
                latitude={userLat}
                longitude={userLng}
                countryName="Nigeria"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
