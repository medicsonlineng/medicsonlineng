"use client";

import React, { useState, useMemo, useRef } from "react";
import { toast } from "sonner";
import { LocationPickerMap, type GeocodeSuggestion } from "@/components/common/LocationPickerMap";
import { resolveCurrentClientLocation, type ResolvedClientLocation } from "@/lib/client-geolocation";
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
  const [locating, setLocating] = useState(false);
  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [showSuggest, setShowSuggest] = useState(false);
  const [areaInput, setAreaInput] = useState(initialUserAddress);
  const [approxCandidate, setApproxCandidate] = useState<{
    loc: ResolvedClientLocation;
    resolvedAddr: string;
  } | null>(null);
  const areaInputRef = useRef<HTMLInputElement>(null);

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
    const dest = clinicCoords
      ? `${clinicCoords.lat},${clinicCoords.lng}`
      : [clinic.address, clinic.city_name, clinic.state_name, clinic.country_name]
          .filter(Boolean)
          .join(", ");
    if (!dest) return null;
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
      `${userLat},${userLng}`
    )}&destination=${encodeURIComponent(dest)}`;
  }, [hasUserLoc, userLat, userLng, clinicCoords, clinic]);

  const handleSpotMyLocation = async () => {
    setLocating(true);
    setApproxCandidate(null);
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

      if (loc.isApproximate) {
        setApproxCandidate({ loc, resolvedAddr });
        areaInputRef.current?.focus();
        toast.warning(
          `Your device/ISP returned an approximate gateway (${resolvedAddr}). Enable Precise GPS or type your real city/street below.`
        );
        return;
      }

      setUserLat(loc.latitude);
      setUserLng(loc.longitude);
      setUserAddress(resolvedAddr);
      setAreaInput(resolvedAddr);
      toast.success(`Exact location pinned: ${resolvedAddr}`);
    } finally {
      setLocating(false);
    }
  };

  const handleAreaSearch = async (val: string) => {
    setAreaInput(val);
    setApproxCandidate(null);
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
    setUserLat(lt);
    setUserLng(lg);
    setUserAddress(label);
    setAreaInput(label);
    setShowSuggest(false);
    setSuggestions([]);
    setApproxCandidate(null);
    toast.success(`Location pinned: ${label}`);
  };

  const hasClinicLocation = Boolean(
    clinic.address || clinic.city_name || clinic.state_name || clinicCoords
  );
  if (!hasClinicLocation) return null;

  return (
    <div id="clinic-details-location-map" className="section-bg rounded p-3 p-md-4 mt-5">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div>
          <h5 className="fw-semibold mb-1 d-flex align-items-center gap-2">
            <i className="ph ph-map-trifold text-primary" />
            Location & Directions Map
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
            className="btn btn-sm btn-secondary d-inline-flex align-items-center gap-1"
          >
            <i className="ph ph-crosshair" />
            {locating ? "Locating..." : hasUserLoc ? "Update My Location" : "Spot My Exact Location"}
          </button>
          {routeUrl && (
            <a
              href={routeUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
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
            ref={areaInputRef}
            type="text"
            className="form-control"
            placeholder="Or type your street/city (e.g. Bodija, Ibadan) to spot yourself..."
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
                setApproxCandidate(null);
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
                className="w-100 text-start px-3 py-2 border-0 border-bottom bg-body text-body d-flex align-items-start gap-2 small hover-bg-light"
                onClick={() => applyManualLocation(s)}
              >
                <i className="ph ph-map-pin text-primary mt-1 flex-shrink-0" />
                <span className="lh-sm">{s.display_name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {approxCandidate && (
        <div className="alert alert-warning py-2 px-3 mb-3 font-size-13 d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div>
            <i className="ph ph-warning-circle me-1" />
            Device/ISP reported approximate routing: <strong>{approxCandidate.resolvedAddr}</strong>. Type your
            exact city/street above or use approximate anyway:
          </div>
          <div className="d-flex gap-2">
            <button
              type="button"
              onClick={() => {
                const { loc, resolvedAddr } = approxCandidate;
                if (loc.latitude !== undefined && loc.longitude !== undefined) {
                  setUserLat(loc.latitude);
                  setUserLng(loc.longitude);
                  setUserAddress(resolvedAddr);
                  setAreaInput(resolvedAddr);
                }
                setApproxCandidate(null);
              }}
              className="btn btn-sm btn-warning py-0 px-2"
            >
              Pin Anyway
            </button>
            <button
              type="button"
              onClick={() => {
                setApproxCandidate(null);
                areaInputRef.current?.focus();
              }}
              className="btn btn-sm btn-outline-secondary py-0 px-2"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="row g-3">
        <div className={hasUserLoc ? "col-lg-6" : "col-12"}>
          <div className="bg-body rounded-3 border p-2 h-100">
            <div className="d-flex align-items-center justify-content-between gap-2 px-1 pb-2">
              <span className="badge bg-primary d-inline-flex align-items-center gap-1">
                <i className="ph-fill ph-hospital" />
                Hospital Exact Location
              </span>
              {typeof distanceKm === "number" && (
                <span className="small fw-semibold text-primary">
                  {distanceKm.toFixed(1)} km from you
                </span>
              )}
            </div>
            <LocationPickerMap
              readOnly
              height={300}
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
            <div className="bg-body rounded-3 border p-2 h-100">
              <div className="d-flex align-items-center justify-content-between gap-2 px-1 pb-2">
                <span className="badge bg-success d-inline-flex align-items-center gap-1">
                  <i className="ph-fill ph-crosshair" />
                  My Exact Location
                </span>
                <span className="small text-muted">Pinned Point</span>
              </div>
              <LocationPickerMap
                readOnly
                height={300}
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
