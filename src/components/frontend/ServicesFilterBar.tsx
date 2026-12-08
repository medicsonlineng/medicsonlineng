"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { EnrichedCategory, EnrichedClinic } from "@/lib/frontend-data";
import { type GeocodeSuggestion } from "@/components/common/LocationPickerMap";
import {
  clearUserLocationCookie,
  resolveCurrentClientLocation,
  saveUserLocationCookie,
} from "@/lib/client-geolocation";

export function ServicesFilterBar({
  categories,
  clinics,
  initialCategoryId = "",
  initialClinicId = "",
  initialType = "",
  initialSearch = "",
  initialLat = "",
  initialLng = "",
  initialLoc = "",
}: {
  categories: EnrichedCategory[];
  clinics: Array<EnrichedClinic & { distance_km?: number }>;
  initialCategoryId?: string;
  initialClinicId?: string;
  initialType?: string;
  initialSearch?: string;
  initialLat?: string;
  initialLng?: string;
  initialLoc?: string;
}) {
  const router = useRouter();
  const [search, setSearch] = useState(initialSearch);
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [clinicId, setClinicId] = useState(initialClinicId);
  const [consultType, setConsultType] = useState(initialType);
  const [locAddress, setLocAddress] = useState(initialLoc);
  const [lat, setLat] = useState(initialLat);
  const [lng, setLng] = useState(initialLng);
  const [locating, setLocating] = useState(false);
  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [showSuggest, setShowSuggest] = useState(false);

  useEffect(() => {
    setSearch(initialSearch);
    setCategoryId(initialCategoryId);
    setClinicId(initialClinicId);
    setConsultType(initialType);
    setLocAddress(initialLoc);
    setLat(initialLat);
    setLng(initialLng);
  }, [initialSearch, initialCategoryId, initialClinicId, initialType, initialLoc, initialLat, initialLng]);

  const filteredClinics = useMemo(() => {
    if (!categoryId) return clinics;
    const catNum = Number(categoryId);
    return clinics.filter(
      (c) => Array.isArray(c.category_ids) && c.category_ids.includes(catNum)
    );
  }, [clinics, categoryId]);

  const navigateWith = (next: {
    search?: string;
    categoryId?: string;
    clinicId?: string;
    type?: string;
    lat?: string;
    lng?: string;
    loc?: string;
  }) => {
    const qs = new URLSearchParams();
    const s = (next.search ?? search).trim();
    const cat = next.categoryId ?? categoryId;
    const cl = next.clinicId ?? clinicId;
    const tp = next.type ?? consultType;
    const nextLat = next.lat !== undefined ? next.lat : lat;
    const nextLng = next.lng !== undefined ? next.lng : lng;
    const nextLoc = next.loc !== undefined ? next.loc : locAddress;

    if (s) qs.set("search", s);
    if (cat) qs.set("category_id", cat);
    if (cl) qs.set("clinic_id", cl);
    if (tp) qs.set("type", tp);
    if (nextLat && nextLng) {
      qs.set("lat", nextLat);
      qs.set("lng", nextLng);
      if (nextLoc.trim()) qs.set("loc", nextLoc.trim());
    }
    const queryStr = qs.toString();
    router.push(queryStr ? `/services?${queryStr}` : "/services");
  };

  const handleCategoryChange = (nextCategoryId: string) => {
    setCategoryId(nextCategoryId);
    let nextClinicId = clinicId;
    if (nextCategoryId && nextClinicId) {
      const catNum = Number(nextCategoryId);
      const stillValid = clinics.some(
        (c) =>
          String(c.id) === String(nextClinicId) &&
          Array.isArray(c.category_ids) &&
          c.category_ids.includes(catNum)
      );
      if (!stillValid) nextClinicId = "";
    }
    setClinicId(nextClinicId);
    navigateWith({ categoryId: nextCategoryId, clinicId: nextClinicId });
  };

  const handleClinicChange = (nextClinicId: string) => {
    setClinicId(nextClinicId);
    navigateWith({ clinicId: nextClinicId });
  };

  const handleTypeChange = (nextType: string) => {
    setConsultType(nextType);
    navigateWith({ type: nextType });
  };

  const handleLocChange = async (val: string) => {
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

  const handleSelectSuggestion = (item: GeocodeSuggestion) => {
    const label = item.formatted_address || item.display_name;
    const lt = Number(item.latitude);
    const lg = Number(item.longitude);
    setLocAddress(label);
    setLat(item.latitude);
    setLng(item.longitude);
    setShowSuggest(false);
    setSuggestions([]);
    if (Number.isFinite(lt) && Number.isFinite(lg)) {
      saveUserLocationCookie({ lat: lt, lng: lg, label, source: "manual" });
    }
    navigateWith({ lat: item.latitude, lng: item.longitude, loc: label });
  };

  const handleUseMyLocation = async () => {
    setLocating(true);
    try {
      const loc = await resolveCurrentClientLocation();
      if (!loc.ok || loc.latitude === undefined || loc.longitude === undefined) {
        toast.error(loc.message || "Unable to access your location. Enter your area manually.");
        return;
      }
      const nextLat = loc.latitude.toFixed(6);
      const nextLng = loc.longitude.toFixed(6);
      const label =
        (loc.formatted_address || "").trim() ||
        [loc.city_name, loc.state_name, loc.country_name].filter(Boolean).join(", ") ||
        `${nextLat}, ${nextLng}`;

      setLocAddress(label);
      setLat(nextLat);
      setLng(nextLng);
      setShowSuggest(false);
      setSuggestions([]);
      toast.success(`Showing services near ${label} first`);
      navigateWith({ lat: nextLat, lng: nextLng, loc: label });
    } finally {
      setLocating(false);
    }
  };

  const handleClearLocation = () => {
    clearUserLocationCookie();
    setLocAddress("");
    setLat("");
    setLng("");
    navigateWith({ lat: "", lng: "", loc: "" });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggest(false);
    if (locAddress.trim() && locAddress !== initialLoc) {
      try {
        const r = await fetch(`/api/location/geocode?mode=search&q=${encodeURIComponent(locAddress.trim())}`);
        const d = await r.json();
        const top: GeocodeSuggestion | undefined = Array.isArray(d.results) ? d.results[0] : undefined;
        if (top) {
          handleSelectSuggestion(top);
          return;
        }
      } catch {
        // Fallback to filter submit
      }
    }
    navigateWith({});
  };

  return (
    <form onSubmit={handleSubmit} className="row g-3 section-bg p-3 rounded mb-4">
      <div className="col-md-3">
        <input
          type="text"
          name="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="form-control bg-body border-0"
          placeholder="Search services..."
        />
      </div>
      <div className="col-md-3">
        <select
          name="category_id"
          value={categoryId}
          onChange={(e) => handleCategoryChange(e.target.value)}
          className="form-select bg-body border-0"
          aria-label="Filter by Category"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div className="col-md-3">
        <select
          name="clinic_id"
          value={clinicId}
          onChange={(e) => handleClinicChange(e.target.value)}
          className="form-select bg-body border-0"
          aria-label="Filter by Clinic"
        >
          <option value="">
            {categoryId
              ? `All Clinics (${filteredClinics.length} in category)`
              : "All Clinics (Nearest First)"}
          </option>
          {filteredClinics.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {typeof c.distance_km === "number" ? ` (${c.distance_km.toFixed(1)} km)` : ""}
            </option>
          ))}
        </select>
      </div>
      <div className="col-md-3">
        <select
          name="type"
          value={consultType}
          onChange={(e) => handleTypeChange(e.target.value)}
          className="form-select bg-body border-0"
          aria-label="Filter by Consultation Mode"
        >
          <option value="">All Consultation Modes</option>
          <option value="in_clinic">In-Clinic</option>
          <option value="online">Online / Video</option>
        </select>
      </div>

      <div className="col-md-6 position-relative">
        <div className="input-group bg-body rounded border">
          <span className="input-group-text bg-transparent border-0 text-primary">
            <i className="ph ph-map-pin-line" />
          </span>
          <input
            type="text"
            value={locAddress}
            onChange={(e) => handleLocChange(e.target.value)}
            onFocus={() => suggestions.length > 0 && setShowSuggest(true)}
            className="form-control bg-transparent border-0"
            placeholder="Your city/area to see nearby hospital services first..."
          />
          {locAddress && (
            <button
              type="button"
              onClick={handleClearLocation}
              className="btn btn-link text-muted px-2 border-0"
              title="Clear location"
            >
              <i className="ph ph-x" />
            </button>
          )}
        </div>
        {showSuggest && suggestions.length > 0 && (
          <div
            className="list-group position-absolute start-0 end-0 shadow mt-1 bg-body border rounded"
            style={{ zIndex: 1050, maxHeight: 240, overflowY: "auto" }}
          >
            {suggestions.map((item, idx) => (
              <button
                key={`${item.latitude}-${item.longitude}-${idx}`}
                type="button"
                className="list-group-item list-group-item-action text-start font-size-13 py-2"
                onClick={() => handleSelectSuggestion(item)}
              >
                <i className="ph ph-map-pin text-primary me-2" />
                {item.formatted_address || item.display_name}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="col-md-6 d-flex flex-wrap gap-2 align-items-center">
        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={locating}
          className="btn btn-primary-subtle d-inline-flex align-items-center gap-1"
        >
          <i className={`ph ${locating ? "ph-spinner" : "ph-crosshair"}`} />
          {locating ? "Detecting..." : "Use My Location"}
        </button>
        <button type="submit" className="btn btn-secondary">
          Apply Filters
        </button>
        <Link href="/services" className="btn btn-outline-secondary">
          Reset
        </Link>
      </div>
    </form>
  );
}
