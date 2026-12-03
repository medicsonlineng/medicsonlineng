"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import ConfirmModal from "@/components/shared/ConfirmModal";
import { useI18n } from "@/components/shared/I18nContext";

export default function UserGoogle2FAPage() {
  const { t } = useI18n();
  const [secret, setSecret] = useState("");
  const [qrSvg, setQrSvg] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = () => {
    setFetching(true);
    fetch("/api/auth/user/2fa-info")
      .then((r) => r.json())
      .then((j) => {
        if (j?.data) {
          setSecret(j.data.secret);
          setQrSvg(j.data.qrSvg);
          setEnabled(Boolean(j.data.status));
        }
      })
      .finally(() => setFetching(false));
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
        toast.success(json?.message?.success?.[0] || t("2FA status updated."));
      } else {
        toast.error(json?.message?.error?.[0] || t("Could not update 2FA."));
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
          <h4 className="title mb-3">{t("Two Factor Authenticator")}</h4>
          {fetching ? (
            <div className="py-5 text-center text-muted">{t("Loading...")}</div>
          ) : (
            <>
              <label className="form-label fw-semibold">
                {t("Two Factor Authenticator")} <span className="text-danger">*</span>
              </label>
              <div className="input-group mb-3">
                <input type="text" className="form--control" readOnly value={secret} />
                <button
                  type="button"
                  className="btn--base"
                  onClick={() => {
                    navigator.clipboard.writeText(secret);
                    toast.success(t("Secret key copied!"));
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
              <div className="text--danger small mb-3">
                {t(
                  "Don't forget to add this application in your google authentication app. Otherwise you can't login in your account."
                )}
              </div>
              <button
                type="button"
                className={enabled ? "btn--base bg--warning w-100" : "btn--base w-100"}
                onClick={() => setConfirmOpen(true)}
              >
                {enabled ? t("Disable 2FA Security") : t("Enable 2FA Security")}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="col-xl-6 col-lg-6 mb-20">
        <div className="custom-card p-4 bg-white rounded shadow-sm h-100 text-center">
          <h4 className="title mb-2">{t("Google Authenticator")}</h4>
          <h6 className="mb-3 text-muted">{t("Download Google Authenticator App")}</h6>
          <p className="mb-2">
            {t(
              "Google Authenticator is a multifactor app for mobile devices. It generates timed codes used during the 2-step verification process."
            )}{" "}
            <a
              href="https://support.google.com/accounts/answer/1066447"
              target="_blank"
              rel="noreferrer"
              className="text--base fw-semibold"
            >
              {t("How to setup?")}
            </a>
          </p>
          <img
            src="/frontend/images/element/authenticator.png"
            alt="Google Authenticator"
            style={{ width: "175px", height: "175px", objectFit: "contain", margin: "16px auto" }}
          />
          <div className="d-flex flex-wrap justify-content-center gap-2 mt-2">
            <a
              href="https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2"
              target="_blank"
              rel="noreferrer"
              className="btn--base"
            >
              <i className="fab fa-google-play me-1" /> {t("Download For Android")}
            </a>
            <a
              href="https://apps.apple.com/us/app/google-authenticator/id388497605"
              target="_blank"
              rel="noreferrer"
              className="btn--base"
            >
              <i className="fab fa-apple me-1" /> {t("Download For IOS")}
            </a>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={enabled ? t("Disable Google 2FA?") : t("Enable Google 2FA?")}
        description={t("Are you sure you want to change your two-factor authentication status?")}
        confirmLabel={enabled ? t("Disable") : t("Enable")}
        danger={enabled}
        loading={loading}
        onConfirm={toggle}
      />
    </div>
  );
}
