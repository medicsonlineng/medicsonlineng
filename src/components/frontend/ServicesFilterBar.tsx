"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { EnrichedCategory, EnrichedClinic } from "@/lib/frontend-data";

export function ServicesFilterBar({
  categories,
  clinics,
  initialCategoryId = "",
  initialClinicId = "",
  initialType = "",
  initialSearch = "",
}: {
  categories: EnrichedCategory[];
  clinics: EnrichedClinic[];
  initialCategoryId?: string;
  initialClinicId?: string;
  initialType?: string;
  initialSearch?: string;
}) {
  const router = useRouter();
  const [search, setSearch] = useState(initialSearch);
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [clinicId, setClinicId] = useState(initialClinicId);
  const [consultType, setConsultType] = useState(initialType);

  useEffect(() => {
    setSearch(initialSearch);
    setCategoryId(initialCategoryId);
    setClinicId(initialClinicId);
    setConsultType(initialType);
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
      <div className="col-12 d-flex gap-2">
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
