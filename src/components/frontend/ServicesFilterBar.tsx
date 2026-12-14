"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { EnrichedCategory, EnrichedClinic } from "@/lib/frontend-data";
import { resolveCurrentClientLocation } from "@/lib/client-geolocation";
import { USER_GEO_EVENT, type UserGeoLocation } from "@/lib/geo-cookie";

export function ServicesFilterBar({
  categories,
  clinics,
  initialCategoryId = "",
  initialClinicId = "",
  initialType = "",
  initialSearch = "",
  hasUserGeo = false,
  userLocationLabel = "",
  userGeoSource = "",
}: {
  categories: EnrichedCategory[];
  clinics: EnrichedClinic[];
  initialCategoryId?: string;
  initialClinicId?: string;
  initialType?: string;
  initialSearch?: string;
  hasUserGeo?: boolean;
  userLocationLabel?: string;
  userGeoSource?: string;
}) {
  const router = useRouter();
  const normalizeTypeParam = (val: string) => (val === "video" ? "online" : val);
  const [search, setSearch] = useState(initialSearch);
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [clinicId, setClinicId] = useState(initialClinicId);
  const [consultType, setConsultType] = useState(() => normalizeTypeParam(initialType));
  const [locating, setLocating] = useState(false);
  const [revealLocationBadge, setRevealLocationBadge] = useState(false);
  const [geoInfo, setGeoInfo] = useState({
    active: hasUserGeo,
    label: userLocationLabel,
    source: userGeoSource,
  });

  useEffect(() => {
    setGeoInfo({
      active: hasUserGeo,
      label: userLocationLabel,
      source: userGeoSource,
    });
  }, [hasUserGeo, userLocationLabel, userGeoSource]);

  useEffect(() => {
    const onGeoUpdate = (e: Event) => {
      const detail = (e as CustomEvent<UserGeoLocation | null>).detail;
      if (detail) {
        setGeoInfo({
          active: true,
          label: detail.label || [detail.city, detail.state].filter(Boolean).join(", ") || "",
          source: detail.source,
        });
      } else {
        setGeoInfo({ active: false, label: "", source: "" });
        setRevealLocationBadge(false);
      }
    };
    window.addEventListener(USER_GEO_EVENT, onGeoUpdate);
    return () => window.removeEventListener(USER_GEO_EVENT, onGeoUpdate);
  }, []);

  useEffect(() => {
    setSearch(initialSearch);
    setCategoryId(initialCategoryId);
    setClinicId(initialClinicId);
    setConsultType(initialType === "video" ? "online" : initialType);
  }, [initialSearch, initialCategoryId, initialClinicId, initialType]);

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
  }) => {
    const qs = new URLSearchParams();
    const s = (next.search ?? search).trim();
    const cat = next.categoryId ?? categoryId;
    const cl = next.clinicId ?? clinicId;
    const tp = next.type ?? consultType;
    if (s) qs.set("search", s);
    if (cat) qs.set("category_id", cat);
    if (cl) qs.set("clinic_id", cl);
    if (tp) qs.set("type", tp);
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

  const handleRefineMyLocation = async () => {
    setLocating(true);
    try {
      const loc = await resolveCurrentClientLocation();
      if (!loc.ok || loc.latitude === undefined || loc.longitude === undefined) {
        toast.error(loc.message || "Unable to access your current location.");
        return;
      }
      const label =
        loc.formatted_address ||
        [loc.city_name, loc.state_name].filter(Boolean).join(", ") ||
        `${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)}`;
      setGeoInfo({ active: true, label, source: loc.source });
      setRevealLocationBadge(true);
      toast.success(`Showing services near ${label}`);
      router.refresh();
    } finally {
      setLocating(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
              : "All Clinics"}
          </option>
            {filteredClinics.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {typeof c.distance_km === "number"
                  ? ` (${c.distance_km < 1 ? `${Math.round(c.distance_km * 1000)} m` : `${c.distance_km.toFixed(1)} km`})`
                  : ""}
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
        <div className="col-12 d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div className="d-flex gap-2">
            <button type="submit" className="btn btn-secondary">
              Apply Filters
            </button>
            <Link href="/services" className="btn btn-outline-secondary">
              Reset
            </Link>
          </div>
          <div className="d-flex flex-wrap align-items-center gap-2">
            {revealLocationBadge && geoInfo.active && (
              <span className="badge rounded-pill bg-primary-subtle text-primary font-size-12 px-3 py-2 d-inline-flex align-items-center gap-1">
                <i className="ph ph-map-pin-line" />
                {geoInfo.label
                  ? `Nearest to ${geoInfo.label}`
                  : "Sorted by nearby hospitals"}
              </span>
            )}
            <button
              type="button"
              onClick={handleRefineMyLocation}
              disabled={locating}
              className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
            >
              <i className={`ph ${locating ? "ph-spinner ph-spin" : "ph-crosshair"}`} />
              {locating ? "Locating..." : geoInfo.active ? "Refresh Location" : "Use Exact Location"}
            </button>
          </div>
        </div>
    </form>
  );
}
