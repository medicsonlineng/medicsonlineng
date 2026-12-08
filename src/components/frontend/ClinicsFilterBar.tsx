"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { EnrichedClinic } from "@/lib/frontend-data";
import { ClinicCard } from "@/components/frontend/Cards";
import { LocationPickerMap, type GeocodeSuggestion } from "@/components/common/LocationPickerMap";
import { resolveCurrentClientLocation, type ResolvedClientLocation } from "@/lib/client-geolocation";

export function ClinicsFilterBar({
  initialSearch = "",
  initialLocAddress = "",
  initialLat = "",
  initialLng = "",
  initialRadius = "",
  initialCityId = "",
  initialStateId = "",
  states = [],
  cities = [],
}: {
  initialSearch?: string;
  initialLocAddress?: string;
  initialLat?: string;
  initialLng?: string;
  initialRadius?: string;
  initialCityId?: string;
  initialStateId?: string;
  states: Array<{ id: number; name: string }>;
  cities: Array<{ id: number; name: string; state_id?: number }>;
}) {
  const router = useRouter();
  const [search, setSearch] = useState(initialSearch);
  const [locAddress, setLocAddress] = useState(initialLocAddress);
  const [stateId, setStateId] = useState(initialStateId);
  const [cityId, setCityId] = useState(initialCityId);
  const [lat, setLat] = useState(initialLat);
  const [lng, setLng] = useState(initialLng);
  const [radius, setRadius] = useState(initialRadius || "16");
  const [locating, setLocating] = useState(false);
  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [showSuggest, setShowSuggest] = useState(false);
  const [approxCandidate, setApproxCandidate] = useState<{
    loc: ResolvedClientLocation;
    resolvedAddr: string;
  } | null>(null);
  const locInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSearch(initialSearch);
    setLocAddress(initialLocAddress);
    setLat(initialLat);
    setLng(initialLng);
    setRadius(initialRadius || "16");
    setStateId(initialStateId);
    setCityId(initialCityId);
  }, [initialSearch, initialLocAddress, initialLat, initialLng, initialRadius, initialCityId, initialStateId]);

  const hasGeo = Boolean(lat && lng);

  const pushFilter = (
    overrides?: Partial<{
      search: string;
      locAddress: string;
      stateId: string;
      cityId: string;
      lat: string;
      lng: string;
      radius: string;
    }>
  ) => {
    const nextSearch = overrides?.search ?? search;
    const nextLoc = overrides?.locAddress ?? locAddress;
    const nextState = overrides?.stateId ?? stateId;
    const nextCity = overrides?.cityId ?? cityId;
    const nextLat = overrides?.lat ?? lat;
    const nextLng = overrides?.lng ?? lng;
    const nextRadius = overrides?.radius ?? radius;

    const qs = new URLSearchParams();
    if (nextSearch.trim()) qs.set("search", nextSearch.trim());
    if (nextLoc.trim()) qs.set("loc", nextLoc.trim());
    if (nextState) qs.set("state_id", nextState);
    if (nextCity) qs.set("city_id", nextCity);
    if (nextLat && nextLng) {
      qs.set("lat", nextLat);
      qs.set("lng", nextLng);
      qs.set("radius", nextRadius || "0");
    }
    const str = qs.toString();
    router.push(str ? `/clinics?${str}` : "/clinics");
  };

  const handleLocAddressChange = async (val: string) => {
    setLocAddress(val);
    if (val.trim().length < 3) {
      setSuggestions([]);
      setShowSuggest(false);
      return;
    }
    setShowSuggest(true);
    try {
      const r = await fetch(`/api/location/geocode?mode=search&q=${encodeURIComponent(val.trim())}`);
      const d = await r.json();
      setSuggestions(Array.isArray(d.results) ? d.results : []);
    } catch {
      setSuggestions([]);
    }
  };

  const handleSelectLocSuggestion = (item: GeocodeSuggestion) => {
    const label = item.formatted_address || item.display_name;
    setLocAddress(label);
    setLat(item.latitude);
    setLng(item.longitude);
    setShowSuggest(false);
    setSuggestions([]);
    // Clear confining state/city dropdown filters so nearby radius across LGA/state borders works smoothly
    setStateId("");
    setCityId("");
    pushFilter({
      locAddress: label,
      lat: item.latitude,
      lng: item.longitude,
      radius: radius || "16",
      stateId: "",
      cityId: "",
    });
  };

  const handleUseMyLocation = async () => {
    setLocating(true);
    setApproxCandidate(null);
    try {
      const loc = await resolveCurrentClientLocation();
      if (!loc.ok || loc.latitude === undefined || loc.longitude === undefined) {
        toast.error(loc.message || "Unable to access your location. Enter your city/area or select a state.");
        return;
      }

      const nextLat = loc.latitude.toFixed(6);
      const nextLng = loc.longitude.toFixed(6);
      const resolvedAddr =
        (loc.formatted_address || "").trim() ||
        [loc.city_name, loc.state_name, loc.country_name].filter(Boolean).join(", ") ||
        `${nextLat}, ${nextLng}`;

      if (loc.isApproximate) {
        setApproxCandidate({ loc, resolvedAddr });
        locInputRef.current?.focus();
        toast.warning(
          `Your device/ISP returned an approximate gateway (${resolvedAddr}). Enable Precise GPS or type your real city (e.g. Ibadan, Oyo State) above.`
        );
        return;
      }

      setLocAddress(resolvedAddr);
      setLat(nextLat);
      setLng(nextLng);
      setStateId("");
      setCityId("");
      setShowSuggest(false);
      setSuggestions([]);

      toast.success(`Showing nearest hospitals to ${resolvedAddr}`);
      pushFilter({
        locAddress: resolvedAddr,
        lat: nextLat,
        lng: nextLng,
        radius: radius || "16",
        stateId: "",
        cityId: "",
      });
    } finally {
      setLocating(false);
    }
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggest(false);
    if (locAddress.trim() && (!hasGeo || locAddress !== initialLocAddress)) {
      try {
        const r = await fetch(`/api/location/geocode?mode=search&q=${encodeURIComponent(locAddress.trim())}`);
        const d = await r.json();
        const top: GeocodeSuggestion | undefined = Array.isArray(d.results) ? d.results[0] : undefined;
        if (top) {
          handleSelectLocSuggestion(top);
          return;
        }
      } catch {
        // Proceed with text search fallback
      }
    }
    pushFilter();
  };

  const filteredCities = stateId
    ? cities.filter((c) => !c.state_id || String(c.state_id) === stateId)
    : cities;

  return (
    <div className="section-bg rounded p-3 p-md-4 mb-4">
      <form onSubmit={handleSearchSubmit} className="row g-2 align-items-center">
        <div className="col-lg-3 col-md-6">
          <div className="input-group">
            <span className="input-group-text">
              <i className="ph ph-magnifying-glass" />
            </span>
            <input
              type="text"
              className="form-control"
              placeholder="Hospital, specialty..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="col-lg-3 col-md-6 position-relative">
          <div className="input-group">
            <span className="input-group-text">
              <i className="ph ph-map-pin-line text-primary" />
            </span>
            <input
              ref={locInputRef}
              type="text"
              className="form-control"
              aria-label="Your Location or Area"
              placeholder="Your area/address for nearby..."
              value={locAddress}
              onChange={(e) => {
                setApproxCandidate(null);
                handleLocAddressChange(e.target.value);
              }}
              onFocus={() => suggestions.length > 0 && setShowSuggest(true)}
            />
          </div>
          {showSuggest && suggestions.length > 0 && (
            <div
              className="position-absolute start-0 end-0 mt-1 rounded-3 border bg-body shadow-lg overflow-hidden"
              style={{ zIndex: 1095, maxHeight: 210, overflowY: "auto" }}
            >
              {suggestions.map((s, idx) => (
                <button
                  key={`${s.latitude}-${s.longitude}-${idx}`}
                  type="button"
                  className="w-100 text-start px-3 py-2 border-0 border-bottom bg-body text-body d-flex align-items-start gap-2 small hover-bg-light"
                  onClick={() => handleSelectLocSuggestion(s)}
                >
                  <i className="ph ph-map-pin text-primary mt-1 flex-shrink-0" />
                  <span className="lh-sm">{s.display_name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="col-lg-2 col-md-4 col-sm-6">
          <select
            className="form-select"
            aria-label="Filter by State"
            value={stateId}
            onChange={(e) => {
              setStateId(e.target.value);
              setCityId("");
              pushFilter({ stateId: e.target.value, cityId: "" });
            }}
          >
            <option value="">All States</option>
            {states.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="col-lg-2 col-md-4 col-sm-6">
          <select
            className="form-select"
            aria-label="Filter by City"
            value={cityId}
            onChange={(e) => {
              setCityId(e.target.value);
              pushFilter({ cityId: e.target.value });
            }}
          >
            <option value="">All Cities</option>
            {filteredCities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {approxCandidate && (
        <div className="alert alert-warning py-2 px-3 mt-2 mb-0 font-size-13 d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div>
            <i className="ph ph-warning-circle me-1" />
            Device/ISP returned approximate routing: <strong>{approxCandidate.resolvedAddr}</strong>
            {approxCandidate.loc.accuracyMeters
              ? ` (~${Math.max(1, Math.round(approxCandidate.loc.accuracyMeters / 1000))} km)`
              : ""}
            . Type your city (e.g. <strong>Ibadan</strong>) in the location box above or enable Precise GPS.
          </div>
          <div className="d-flex gap-2">
            <button
              type="button"
              onClick={() => {
                const { loc, resolvedAddr } = approxCandidate;
                if (loc.latitude === undefined || loc.longitude === undefined) return;
                const nLat = loc.latitude.toFixed(6);
                const nLng = loc.longitude.toFixed(6);
                setApproxCandidate(null);
                setLocAddress(resolvedAddr);
                setLat(nLat);
                setLng(nLng);
                setRadius("0");
                pushFilter({
                  locAddress: resolvedAddr,
                  lat: nLat,
                  lng: nLng,
                  radius: "0",
                  stateId: "",
                  cityId: "",
                });
              }}
              className="btn btn-sm btn-warning py-0 px-2"
            >
              Sort Anyway (All Distances)
            </button>
            <button
              type="button"
              onClick={() => {
                setApproxCandidate(null);
                locInputRef.current?.focus();
              }}
              className="btn btn-sm btn-outline-secondary py-0 px-2"
            >
              Type City Instead
            </button>
          </div>
        </div>
      )}

      {hasGeo && (
          <div className="col-lg-2 col-md-4">
            <select
              className="form-select"
              aria-label="Distance Radius"
              value={radius}
              onChange={(e) => {
                setRadius(e.target.value);
                pushFilter({ radius: e.target.value });
              }}
            >
              <option value="16">Within 16 km</option>
              <option value="50">Within 50 km</option>
              <option value="0">All Distances</option>
            </select>
          </div>
        )}

        <div className={`${hasGeo ? "col-12" : "col-lg-2 col-md-12"} d-flex flex-wrap gap-2 justify-content-lg-end`}>
          <button type="submit" className="btn btn-primary btn-sm px-3">
            Search
          </button>
          <button
            type="button"
            disabled={locating}
            onClick={handleUseMyLocation}
            className="btn btn-secondary btn-sm px-3 d-inline-flex align-items-center gap-1"
          >
            <i className="ph ph-navigation-arrow" />
            {locating ? "Locating..." : hasGeo ? "Refresh GPS" : "Use My Location"}
          </button>
          {(hasGeo || search || locAddress || cityId || stateId) && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setLocAddress("");
                setStateId("");
                setCityId("");
                setLat("");
                setLng("");
                router.push("/clinics");
              }}
              className="btn btn-primary-subtle btn-sm"
            >
              Reset
            </button>
          )}
        </div>
      </form>

      {approxCandidate && (
        <div className="alert alert-warning py-2 px-3 mt-2 mb-0 font-size-13 d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div>
            <i className="ph ph-warning-circle me-1" />
            Device/ISP returned approximate routing: <strong>{approxCandidate.resolvedAddr}</strong>
            {approxCandidate.loc.accuracyMeters
              ? ` (~${Math.max(1, Math.round(approxCandidate.loc.accuracyMeters / 1000))} km)`
              : ""}
            . Type your city (e.g. <strong>Ibadan</strong>) in the location box above or enable Precise GPS.
          </div>
          <div className="d-flex gap-2">
            <button
              type="button"
              onClick={() => {
                const { loc, resolvedAddr } = approxCandidate;
                if (loc.latitude === undefined || loc.longitude === undefined) return;
                const nLat = loc.latitude.toFixed(6);
                const nLng = loc.longitude.toFixed(6);
                setApproxCandidate(null);
                setLocAddress(resolvedAddr);
                setLat(nLat);
                setLng(nLng);
                setRadius("0");
                pushFilter({
                  locAddress: resolvedAddr,
                  lat: nLat,
                  lng: nLng,
                  radius: "0",
                  stateId: "",
                  cityId: "",
                });
              }}
              className="btn btn-sm btn-warning py-0 px-2"
            >
              Sort Anyway (All Distances)
            </button>
            <button
              type="button"
              onClick={() => {
                setApproxCandidate(null);
                locInputRef.current?.focus();
              }}
              className="btn btn-sm btn-outline-secondary py-0 px-2"
            >
              Type City Instead
            </button>
          </div>
        </div>
      )}

      {hasGeo && (
        <div className="mt-2 pt-2 border-top d-flex flex-wrap align-items-center justify-content-between gap-2 font-size-13">
          <div className="text-primary fw-semibold d-flex align-items-center gap-1">
            <i className="ph-fill ph-map-pin" />
            <span>
              Nearest hospitals to{" "}
              <span className="text-body">{locAddress || `${lat}, ${lng}`}</span>
              {radius !== "0" ? ` (within ${radius} km)` : " (all distances)"}
            </span>
          </div>
          {radius !== "0" && (
            <div className="d-flex gap-2">
              {radius !== "50" && (
                <button
                  type="button"
                  onClick={() => {
                    setRadius("50");
                    pushFilter({ radius: "50" });
                  }}
                  className="btn btn-sm btn-outline-primary py-0 px-2"
                >
                  Expand to 50 km
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setRadius("0");
                  pushFilter({ radius: "0" });
                }}
                className="btn btn-sm btn-outline-secondary py-0 px-2"
              >
                Show All Distances
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ClinicsExplorerClient({
  clinics,
  userLat,
  userLng,
  userAddress,
  radiusKm,
  hasGeo,
}: {
  clinics: EnrichedClinic[];
  userLat?: number;
  userLng?: number;
  userAddress?: string;
  radiusKm?: number;
  hasGeo: boolean;
}) {
  const router = useRouter();
  const mapSectionRef = useRef<HTMLDivElement>(null);
  const [showMap, setShowMap] = useState(true);
  const [selectedClinicId, setSelectedClinicId] = useState<number | null>(clinics[0]?.id ?? null);

  useEffect(() => {
    setSelectedClinicId((prev) =>
      prev && clinics.some((c) => c.id === prev) ? prev : clinics[0]?.id ?? null
    );
  }, [clinics]);

  const focusedClinic = clinics.find((c) => c.id === selectedClinicId) || clinics[0];

  const expandRadius = (nextRadius: string) => {
    if (!userLat || !userLng) return;
    const qs = new URLSearchParams();
    if (userAddress) qs.set("loc", userAddress);
    qs.set("lat", String(userLat));
    qs.set("lng", String(userLng));
    qs.set("radius", nextRadius);
    router.push(`/clinics?${qs.toString()}`);
  };

  const routeUrl =
    hasGeo &&
    userLat !== undefined &&
    userLng !== undefined &&
    focusedClinic?.latitude &&
    focusedClinic?.longitude
      ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
          `${userLat},${userLng}`
        )}&destination=${encodeURIComponent(`${focusedClinic.latitude},${focusedClinic.longitude}`)}`
      : null;

  return (
    <div>
      {/* 1. List of Hospitals First — Always Immediately Visible */}
      {clinics.length > 0 ? (
        <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-4">
          {clinics.map((c) => {
            const isPinned = focusedClinic?.id === c.id;
            return (
              <div key={c.id} className="col d-flex flex-column gap-2">
                <div className="flex-grow-1 position-relative">
                  <ClinicCard clinic={c} />
                </div>
                <div className="d-flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedClinicId(c.id);
                      setShowMap(true);
                      mapSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    className={`btn btn-sm flex-grow-1 ${
                      isPinned ? "btn-primary" : "btn-outline-primary"
                    }`}
                  >
                    <i className="ph ph-map-pin-line me-1" />
                    {isPinned ? "Viewing on Map" : "Show on Map"}
                  </button>
                  <Link href={`/clinic-details/${c.id}`} className="btn btn-sm btn-primary-subtle">
                    Details
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="section-bg rounded text-center py-5 px-3">
          <i className="ph ph-hospital text-muted d-block mb-2" style={{ fontSize: 38 }} />
          <p className="text-muted mb-3">
            {hasGeo && radiusKm
              ? `No clinics found within ${radiusKm} km of ${userAddress || "your location"}.`
              : "No clinics found matching your filter criteria."}
          </p>
          {hasGeo && radiusKm ? (
            <div className="d-flex justify-content-center gap-2 flex-wrap">
              {radiusKm < 50 && (
                <button
                  type="button"
                  onClick={() => expandRadius("50")}
                  className="btn btn-sm btn-primary"
                >
                  Search Within 50 km
                </button>
              )}
              <button
                type="button"
                onClick={() => expandRadius("0")}
                className="btn btn-sm btn-secondary"
              >
                Show Nearest Clinics Nationwide
              </button>
            </div>
          ) : null}
        </div>
      )}

      {/* 2. Clean Location Map Section Below List (Distinct Hospital Exact Pin & User Exact Pin) */}
      {(focusedClinic || hasGeo) && (
        <div id="clinics-map-section" ref={mapSectionRef} className="section-bg rounded p-3 p-md-4 mt-5">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <h6 className="fw-semibold mb-0 d-flex align-items-center gap-2">
              <i className="ph ph-map-trifold text-primary" />
              Exact Location Map
            </h6>
            <div className="d-flex align-items-center gap-2">
              {routeUrl && (
                <a
                  href={routeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-sm btn-outline-primary py-0 px-2"
                >
                  <i className="ph ph-path me-1" />
                  Route From My Location
                </a>
              )}
              <button
                type="button"
                onClick={() => setShowMap((v) => !v)}
                className="btn btn-sm btn-primary-subtle py-0 px-2"
              >
                {showMap ? "Hide Map" : "Show Map"}
              </button>
            </div>
          </div>

          {showMap && (
            <div className="row g-3">
              {focusedClinic && (
                <div className={hasGeo ? "col-lg-6" : "col-12"}>
                  <div className="bg-body rounded-3 border p-2 h-100">
                    <div className="d-flex align-items-center justify-content-between gap-2 px-1 pb-2">
                      <span className="badge bg-primary d-inline-flex align-items-center gap-1">
                        <i className="ph-fill ph-hospital" />
                        Hospital Exact Location
                      </span>
                      {typeof focusedClinic.distance_km === "number" && (
                        <span className="small fw-semibold text-primary">
                          {focusedClinic.distance_km.toFixed(1)} km from you
                        </span>
                      )}
                    </div>
                    <LocationPickerMap
                      readOnly
                      height={270}
                      address={
                        focusedClinic.address ||
                        [focusedClinic.city_name, focusedClinic.state_name].filter(Boolean).join(", ")
                      }
                      latitude={focusedClinic.latitude}
                      longitude={focusedClinic.longitude}
                      cityName={focusedClinic.city_name || ""}
                      stateName={focusedClinic.state_name || ""}
                      countryName={focusedClinic.country_name || "Nigeria"}
                    />
                  </div>
                </div>
              )}

              {hasGeo && userLat !== undefined && userLng !== undefined && (
                <div className={focusedClinic ? "col-lg-6" : "col-12"}>
                  <div className="bg-body rounded-3 border p-2 h-100">
                    <div className="d-flex align-items-center justify-content-between gap-2 px-1 pb-2">
                      <span className="badge bg-success d-inline-flex align-items-center gap-1">
                        <i className="ph-fill ph-crosshair" />
                        My Exact Location
                      </span>
                      <span className="small text-muted">GPS / Pinned Point</span>
                    </div>
                    <LocationPickerMap
                      readOnly
                      height={270}
                      address={userAddress || `${userLat.toFixed(5)}, ${userLng.toFixed(5)}`}
                      latitude={userLat}
                      longitude={userLng}
                      countryName="Nigeria"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
