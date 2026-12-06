"use client";

import Link from "next/link";
import { useI18n } from "@/components/shared/I18nContext";

export interface QuickFamilyMember {
  _id: string;
  name: string;
  relationship: string;
  gender: string;
  age: string;
  age_type: string;
  phone?: string;
}

export interface QuickSavedAddress {
  _id: string;
  label: string;
  recipient_name?: string;
  phone?: string;
  formatted: string;
  is_default?: boolean;
}

export function FamilyMemberQuickPicker({
  members,
  selfProfile,
  onSelect,
}: {
  members: QuickFamilyMember[];
  selfProfile?: { name: string; phone?: string };
  onSelect: (m: {
    name: string;
    gender?: string;
    age?: string;
    age_type?: string;
    phone?: string;
  }) => void;
}) {
  const { t } = useI18n();
  if (members.length === 0 && !selfProfile?.name) return null;

  return (
    <div className="mb-3">
      <div className="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
        <small className="fw-semibold text-muted">
          <i className="fas fa-users text--base me-1" />
          {t("Booking For (Quick Fill)")}
        </small>
        <Link href="/user/family-members" className="small text--base text-decoration-none">
          {t("Manage Family")}
        </Link>
      </div>
      <div className="d-flex flex-wrap gap-2">
        {selfProfile?.name && (
          <button
            type="button"
            className="btn btn-sm btn-outline-primary"
            style={{ borderRadius: 20, fontSize: 12 }}
            onClick={() =>
              onSelect({
                name: selfProfile.name,
                phone: selfProfile.phone,
              })
            }
          >
            <i className="fas fa-user me-1" />
            {t("Myself")} ({selfProfile.name})
          </button>
        )}
        {members.map((m) => (
          <button
            key={m._id}
            type="button"
            className="btn btn-sm btn-outline-secondary"
            style={{ borderRadius: 20, fontSize: 12 }}
            onClick={() =>
              onSelect({
                name: m.name,
                gender: m.gender.toLowerCase(),
                age: m.age,
                age_type: m.age_type,
                phone: m.phone,
              })
            }
          >
            {m.name} ({m.relationship})
          </button>
        ))}
      </div>
    </div>
  );
}

export function SavedAddressQuickPicker({
  addresses,
  onSelect,
}: {
  addresses: QuickSavedAddress[];
  onSelect: (addr: QuickSavedAddress) => void;
}) {
  const { t } = useI18n();
  if (addresses.length === 0) {
    return (
      <div className="mb-2 d-flex justify-content-end">
        <Link href="/user/addresses" className="small text--base text-decoration-none">
          <i className="fas fa-map-marker-alt me-1" />
          {t("Save an address for faster booking")}
        </Link>
      </div>
    );
  }

  return (
    <div className="mb-2">
      <div className="d-flex justify-content-between align-items-center mb-1 flex-wrap gap-2">
        <small className="fw-semibold text-muted">
          <i className="fas fa-map-marker-alt text--base me-1" />
          {t("Saved Addresses (Click to fill)")}
        </small>
        <Link href="/user/addresses" className="small text--base text-decoration-none">
          {t("Manage Addresses")}
        </Link>
      </div>
      <div className="d-flex flex-wrap gap-2">
        {addresses.map((a) => (
          <button
            key={a._id}
            type="button"
            className="btn btn-sm btn-outline-primary"
            style={{ borderRadius: 20, fontSize: 12 }}
            title={a.formatted}
            onClick={() => onSelect(a)}
          >
            <i className="fas fa-home me-1" />
            {a.label}
            {a.is_default ? ` · ${t("Default")}` : ""}
          </button>
        ))}
      </div>
    </div>
  );
}
