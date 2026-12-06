"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import AdminModal from "@/components/admin/AdminModal";
import ConfirmModal from "@/components/shared/ConfirmModal";
import { useI18n } from "@/components/shared/I18nContext";

interface AddressItem {
  _id: string;
  label: string;
  name: string;
  phone: string;
  address1: string;
  address2?: string;
  area?: string;
  lga?: string;
  landmark?: string;
  city: string;
  state: string;
  postal_code?: string;
  is_default: boolean;
}

const NIGERIAN_STATES = [
  "Lagos",
  "Abuja (FCT)",
  "Ogun",
  "Oyo",
  "Rivers",
  "Kano",
  "Kaduna",
  "Enugu",
  "Anambra",
  "Delta",
  "Edo",
  "Abia",
  "Adamawa",
  "Akwa Ibom",
  "Bauchi",
  "Bayelsa",
  "Benue",
  "Borno",
  "Cross River",
  "Ebonyi",
  "Ekiti",
  "Gombe",
  "Imo",
  "Jigawa",
  "Katsina",
  "Kebbi",
  "Kogi",
  "Kwara",
  "Nasarawa",
  "Niger",
  "Ondo",
  "Osun",
  "Plateau",
  "Sokoto",
  "Taraba",
  "Yobe",
  "Zamfara",
];

export default function UserAddressesPage() {
  const { t } = useI18n();
  const [addresses, setAddresses] = useState<AddressItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AddressItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AddressItem | null>(null);
  const [saving, setSaving] = useState(false);

  const [label, setLabel] = useState("Home");
  const [recipientName, setRecipientName] = useState("");
  const [phone, setPhone] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [area, setArea] = useState("");
  const [lga, setLga] = useState("");
  const [landmark, setLandmark] = useState("");
  const [city, setCity] = useState("Lagos");
  const [stateName, setStateName] = useState("Lagos");
  const [postalCode, setPostalCode] = useState("");
  const [isDefault, setIsDefault] = useState(false);

  const load = () => {
    setLoading(true);
    fetch("/api/user/addresses")
      .then((r) => r.json())
      .then((j) => setAddresses(j?.data?.addresses || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setLabel("Home");
    setRecipientName("");
    setPhone("");
    setAddressLine1("");
    setAddressLine2("");
    setArea("");
    setLga("");
    setLandmark("");
    setCity("Lagos");
    setStateName("Lagos");
    setPostalCode("");
    setIsDefault(addresses.length === 0);
    setModalOpen(true);
  };

  const openEdit = (a: AddressItem) => {
    setEditing(a);
    setLabel(a.label || "Home");
    setRecipientName(a.name || "");
    setPhone(a.phone || "");
    setAddressLine1(a.address1 || "");
    setAddressLine2(a.address2 || "");
    setArea(a.area || "");
    setLga(a.lga || "");
    setLandmark(a.landmark || "");
    setCity(a.city || "Lagos");
    setStateName(a.state || "Lagos");
    setPostalCode(a.postal_code || "");
    setIsDefault(Boolean(a.is_default));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/user/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: editing ? "update" : "create",
          id: editing?._id,
          label,
          name: recipientName,
          phone,
          address1: addressLine1,
          address2: addressLine2,
          area,
          lga,
          landmark,
          city,
          state: stateName,
          postal_code: postalCode,
          is_default: isDefault,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Could not save address."));
        return;
      }
      toast.success(editing ? t("Address updated!") : t("Address saved!"));
      setModalOpen(false);
      load();
    } finally {
      setSaving(false);
    }
  };

  const setDefault = async (id: string) => {
    const res = await fetch("/api/user/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "set-default", id }),
    });
    if (res.ok) {
      toast.success(t("Default address updated."));
      load();
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch("/api/user/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "delete", id: deleteTarget._id }),
    });
    if (res.ok) {
      toast.success(t("Address deleted."));
      setDeleteTarget(null);
      load();
    }
  };

  return (
    <div className="table-area mt-10">
      <div className="table-wrapper">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <div>
            <h4 className="title mb-1">{t("My Saved Addresses")}</h4>
            <p className="small text-muted mb-0">
              {t("Save home or work addresses for quick one-click home service & health package booking.")}
            </p>
          </div>
          <button type="button" className="btn--base small" onClick={openCreate}>
            <i className="las la-plus me-1" /> {t("Add New Address")}
          </button>
        </div>

        {loading ? (
          <div className="text-center py-5 text-muted">{t("Loading...")}</div>
        ) : addresses.length === 0 ? (
          <div className="alert alert-primary text-center mb-0">
            {t("No saved addresses yet. Add your first address for faster home service checkouts.")}
          </div>
        ) : (
          <div className="row g-3">
            {addresses.map((a) => (
              <div key={a._id} className="col-lg-6">
                <div
                  className="p-3 rounded h-100 d-flex flex-column justify-content-between"
                  style={{
                    border: a.is_default ? "1.5px solid #637DFE" : "1px solid #E2E8F0",
                    background: a.is_default ? "rgba(99, 125, 254, 0.04)" : "#FFFFFF",
                  }}
                >
                  <div>
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <span className="fw-bold">
                        <i className="las la-map-marker text--base me-1" />
                        {a.label}
                      </span>
                      {a.is_default && (
                        <span className="badge bg--base text-white">{t("Default")}</span>
                      )}
                    </div>
                    {a.name && <div className="small fw-semibold">{a.name}</div>}
                    <p className="small text-muted mb-1">
                      {[a.address1, a.address2, a.area, a.lga ? `${a.lga} LGA` : "", a.city, a.state]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                    {a.landmark && (
                      <p className="small text-muted mb-1">
                        <strong>{t("Landmark")}:</strong> {a.landmark}
                      </p>
                    )}
                    {a.phone && (
                      <p className="small text-muted mb-2">
                        <i className="las la-phone me-1" /> {a.phone}
                      </p>
                    )}
                  </div>

                  <div className="d-flex flex-wrap gap-2 pt-2 border-top">
                    {!a.is_default && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={() => setDefault(a._id)}
                      >
                        {t("Set Default")}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      onClick={() => openEdit(a)}
                    >
                      <i className="las la-edit me-1" /> {t("Edit")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => setDeleteTarget(a)}
                    >
                      <i className="las la-trash me-1" /> {t("Delete")}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <AdminModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t("Edit Address") : t("Add New Address")}
        size="lg"
      >
        <form onSubmit={handleSave}>
          <div className="row g-3">
            <div className="col-md-4">
              <label className="mb-1">{t("Address Label")}</label>
              <select
                className="form--control"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              >
                <option value="Home">{t("Home")}</option>
                <option value="Office / Work">{t("Office / Work")}</option>
                <option value="Parents / Family">{t("Parents / Family")}</option>
                <option value="Other">{t("Other")}</option>
              </select>
            </div>
            <div className="col-md-4">
              <label className="mb-1">{t("Recipient Name")}</label>
              <input
                type="text"
                className="form--control"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder={t("Full Name")}
              />
            </div>
            <div className="col-md-4">
              <label className="mb-1">{t("Phone Number")} *</label>
              <input
                type="tel"
                className="form--control"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+234 800 000 0000"
              />
            </div>
            <div className="col-md-8">
              <label className="mb-1">{t("Street Address")} *</label>
              <input
                type="text"
                className="form--control"
                required
                value={addressLine1}
                onChange={(e) => setAddressLine1(e.target.value)}
                placeholder={t("House number & street name")}
              />
            </div>
            <div className="col-md-4">
              <label className="mb-1">{t("Apt / Estate / Floor")}</label>
              <input
                type="text"
                className="form--control"
                value={addressLine2}
                onChange={(e) => setAddressLine2(e.target.value)}
                placeholder={t("Optional")}
              />
            </div>
            <div className="col-md-4">
              <label className="mb-1">{t("Area / District")}</label>
              <input
                type="text"
                className="form--control"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder={t("e.g., Lekki Phase 1, Ikeja GRA")}
              />
            </div>
            <div className="col-md-4">
              <label className="mb-1">{t("LGA")}</label>
              <input
                type="text"
                className="form--control"
                value={lga}
                onChange={(e) => setLga(e.target.value)}
                placeholder={t("e.g., Eti-Osa, Ikeja")}
              />
            </div>
            <div className="col-md-4">
              <label className="mb-1">{t("Nearest Landmark")}</label>
              <input
                type="text"
                className="form--control"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder={t("e.g., Opposite Shoprite")}
              />
            </div>
            <div className="col-md-4">
              <label className="mb-1">{t("City")} *</label>
              <input
                type="text"
                className="form--control"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
            </div>
            <div className="col-md-4">
              <label className="mb-1">{t("State")} *</label>
              <select
                className="form--control"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
              >
                {NIGERIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-md-4">
              <label className="mb-1">{t("Postal Code")}</label>
              <input
                type="text"
                className="form--control"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                placeholder="100001"
              />
            </div>
            <div className="col-12">
              <div className="form-check">
                <input
                  id="addrDefaultCheck"
                  type="checkbox"
                  className="form-check-input"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                />
                <label className="form-check-label" htmlFor="addrDefaultCheck">
                  {t("Set as my default address")}
                </label>
              </div>
            </div>
          </div>

          <div className="d-flex justify-content-end gap-2 mt-4">
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              {t("Cancel")}
            </button>
            <button type="submit" className="btn--base" disabled={saving}>
              {saving ? t("Saving...") : t("Save Address")}
            </button>
          </div>
        </form>
      </AdminModal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t("Delete Address")}
        description={t("Are you sure you want to remove this saved address?")}
        confirmLabel={t("Delete")}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
