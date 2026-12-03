"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import ConfirmModal from "@/components/shared/ConfirmModal";

export default function UserGoogle2FAPage() {
  const [secret, setSecret] = useState("");
  const [qrSvg, setQrSvg] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = () => {
    fetch("/api/auth/user/2fa-info")
      .then((r) => r.json())
      .then((j) => {
        if (j?.data) {
          setSecret(j.data.secret);
          setQrSvg(j.data.qrSvg);
          setEnabled(Boolean(j.data.status));
        }
      });
  };

  useEffect(() => {
    load();
  }, []);

  const toggle = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/user/2fa-toggle", { method: "POST" });
      const json = await res.json();
      if (res.ok) {
        setEnabled(Boolean(json?.data?.two_factor_status));
        toast.success(json?.message?.success?.[0] || "2FA status updated.");
      } else {
        toast.error(json?.message?.error?.[0] || "Could not update 2FA.");
      }
    } finally {
      setLoading(false);
      setConfirmOpen(false);
    }
  };

  return (
    <div className="row mb-20-none mt-10 tow-fa-security">
      <div className="col-xl-6 col-lg-6 mb-20">
        <div className="custom-card p-4 bg-white rounded shadow-sm h-100">
          <h4 className="title mb-3">Two Factor Authenticator</h4>
          <div className="input-group mb-4">
            <input type="text" className="form--control" readOnly value={secret} />
            <button
              type="button"
              className="btn--base"
              onClick={() => {
                navigator.clipboard.writeText(secret);
                toast.success("Secret key copied!");
              }}
            >
              <i className="las la-copy" />
            </button>
          </div>
          {qrSvg && (
            <div
              className="text-center my-4"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          )}
          <button
            type="button"
            className={enabled ? "btn btn-danger w-100 py-2 fw-bold" : "btn--base w-100"}
            onClick={() => setConfirmOpen(true)}
          >
            {enabled ? "Disable 2FA Security" : "Enable 2FA Security"}
          </button>
        </div>
      </div>

      <div className="col-xl-6 col-lg-6 mb-20">
        <div className="custom-card p-4 bg-white rounded shadow-sm h-100 text-center">
          <h4 className="title mb-3">Google Authenticator</h4>
          <p className="mb-4">
            Google Authenticator is a multifactor app for mobile devices. It generates timed codes used during the 2-step verification process.
          </p>
          <img
            src="/frontend/images/element/authenticator.png"
            alt="Google Authenticator"
            style={{ width: "193px", height: "193px", objectFit: "contain", marginBottom: "20px" }}
          />
          <div className="d-flex justify-content-center gap-3">
            <a
              href="https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2"
              target="_blank"
              rel="noreferrer"
              className="btn--base"
            >
              Download App
            </a>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={enabled ? "Disable Google 2FA?" : "Enable Google 2FA?"}
        description="Are you sure you want to change your two-factor authentication status?"
        confirmLabel={enabled ? "Disable" : "Enable"}
        danger={enabled}
        loading={loading}
        onConfirm={toggle}
      />
    </div>
  );
}
