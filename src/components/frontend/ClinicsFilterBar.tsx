"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export function ClinicsFilterBar({
  initialSearch = "",
  initialLat = "",
  initialLng = "",
  initialRadius = "",
  initialCityId = "",
  initialStateId = "",
  states = [],
  cities = [],
}: {
  initialSearch?: string;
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
  const [stateId, setStateId] = useState(initialStateId);
  const [cityId, setCityId] = useState(initialCityId);
  const [lat, setLat] = useState(initialLat);
  const [lng, setLng] = useState(initialLng);
  const [radius, setRadius] = useState(initialRadius || "16");
  const [locating, setLocating] = useState(false);

  const hasGeo = Boolean(lat && lng);

  const pushFilter = (overrides?: Partial<{
    search: string;
    stateId: string;
    cityId: string;
    lat: string;
    lng: string;
    radius: string;
  }>) => {
    const nextSearch = overrides?.search ?? search;
    const nextState = overrides?.stateId ?? stateId;
    const nextCity = overrides?.cityId ?? cityId;
    const nextLat = overrides?.lat ?? lat;
    const nextLng = overrides?.lng ?? lng;
    const nextRadius = overrides?.radius ?? radius;

    const qs = new URLSearchParams();
    if (nextSearch.trim()) qs.set("search", nextSearch.trim());
    if (nextState) qs.set("state_id", nextState);
    if (nextCity) qs.set("city_id", nextCity);
    if (nextLat && nextLng) {
      qs.set("lat", nextLat);
      qs.set("lng", nextLng);
      if (nextRadius && nextRadius !== "0") qs.set("radius", nextRadius);
    }
    const str = qs.toString();
    router.push(str ? `/clinics?${str}` : "/clinics");
  };

  const handleUseMyLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.error("Geolocation is not supported in this browser. Pick a state/city instead.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = pos.coords.latitude.toFixed(6);
        const nextLng = pos.coords.longitude.toFixed(6);
        setLat(nextLat);
        setLng(nextLng);
        setLocating(false);
        toast.success("Sorting hospitals closest to your location!");
        pushFilter({ lat: nextLat, lng: nextLng, radius });
      },
      () => {
        setLocating(false);
        toast.info("Location permission declined. Showing all hospitals or select a Nigerian city below.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const filteredCities = stateId
    ? cities.filter((c) => !c.state_id || String(c.state_id) === stateId)
    : cities;

  return (
    <div className="section-bg rounded p-3 p-md-4 mb-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          pushFilter();
        }}
        className="row g-2 align-items-center"
      >
        <div className={hasGeo ? "col-lg-3 col-md-6" : "col-lg-4 col-md-6"}>
          <div className="input-group">
            <span className="input-group-text">
              <i className="ph ph-magnifying-glass" />
            </span>
            <input
              type="text"
              className="form-control"
              placeholder="Search hospitals, areas, specialties..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="col-lg-2 col-md-3 col-sm-6">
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

        <div className="col-lg-2 col-md-3 col-sm-6">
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

        <div className={`${hasGeo ? "col-lg-3" : "col-lg-4"} col-md-8 d-flex flex-wrap gap-2 justify-content-lg-end`}>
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
            {locating ? "Locating..." : hasGeo ? "Update GPS" : "Use My Location"}
          </button>
          {(hasGeo || search || cityId || stateId) && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setStateId("");
                setCityId("");
                setLat("");
                setLng("");
                router.push("/clinics");
              }}
              className="btn btn-outline-secondary btn-sm"
            >
              Reset
            </button>
          )}
        </div>
      </form>

      {hasGeo && (
        <div className="mt-2 pt-2 border-top d-flex flex-wrap align-items-center gap-2 font-size-13 text-primary fw-semibold">
          <i className="ph-fill ph-map-pin" />
          <span>
            Showing nearest hospitals sorted by distance from your location
            {radius !== "0" ? ` (within ${radius} km)` : " (nationwide distances)"}
          </span>
        </div>
      )}
    </div>
  );
}
