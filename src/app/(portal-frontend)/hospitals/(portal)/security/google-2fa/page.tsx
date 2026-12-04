"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import ConfirmModal from "@/components/shared/ConfirmModal";
import { useI18n } from "@/components/shared/I18nContext";

export default function HospitalGoogle2FAPage() {
  const { t } = useI18n();
  const [secret, setSecret] = useState("");
  const [qrSvg, setQrSvg] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setFetching(true);
    fetch("/api/auth/hospital/2fa-info")
      .then((r) => r.json())
      .then((j) => {
        if (j?.data) {
          setSecret(j.data.secret);
          setQrSvg(j.data.qrSvg);
          setEnabled(Boolean(j.data.status));
        }
      })
      .finally(() => setFetching(false));
  }, []);

  const toggle = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/hospital/2fa-toggle", { method: "POST" });
      const json = await res.json();
      if (res.ok) {
        setEnabled(Boolean(json?.data?.two_factor_status));
        toast.success(json?.message?.success?.[0] || t("2FA status updated."));
      } else {
        toast.error(json?.message?.error?.[0] || t("Failed to update 2FA."));
      }
    } finally {
      setLoading(false);
      setConfirmOpen(false);
    }
  };

  return (
    <div className="tow-fa-security">
      <div className="row mb-20-none">
        <div className="col-xl-6 col-lg-6 mb-20">
          <div className="two-authentic mt-10">
            <div className="dashboard-header-wrapper">
              <h4 className="title">{t("Two Factor Authenticator")}</h4>
            </div>
            <div className="card-body">
              {fetching ? (
                <div className="py-5 text-center text-muted">{t("Loading...")}</div>
              ) : (
                <div className="card-form">
                  <div className="row">
                    <div className="col-xl-12 col-lg-12 form-group">
                      <label>
                        {t("Two Factor Authenticator")}
                        <span>*</span>
                      </label>
                      <div className="input-group">
                        <input type="text" className="form--control" readOnly value={secret} />
                        <div
                          className="input-group-text copytext"
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            navigator.clipboard.writeText(secret);
                            toast.success(t("Secret key copied!"));
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              navigator.clipboard.writeText(secret);
                              toast.success(t("Secret key copied!"));
                            }
                          }}
                        >
                          <i className="las la-copy" />
                        </div>
                      </div>
                    </div>
                    <div className="col-xl-12 col-lg-12 form-group">
                      {qrSvg && (
                        <div className="qr-code-thumb text-center my-3" dangerouslySetInnerHTML={{ __html: qrSvg }} />
                      )}
                    </div>
                  </div>
                  <div className="col-xl-12 col-lg-12">
                    <button
                      type="button"
                      className={enabled ? "btn--base bg--warning w-100" : "btn--base w-100"}
                      onClick={() => setConfirmOpen(true)}
                    >
                      {enabled ? t("Disable") : t("Enable")}
                    </button>
                    {enabled && (
                      <div className="text--danger mt-3 small">
                        {t(
                          "Don't forget to add this application in your google authentication app. Otherwise you can't login in your account."
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="col-xl-6 col-lg-6 mb-20">
          <div className="two-authentic mt-10">
            <div className="dashboard-header-wrapper">
              <h4 className="title">{t("Google Authenticator")}</h4>
            </div>
            <div className="card-body">
              <h4 className="mb-3">{t("Download Google Authenticator App")}</h4>
              <p>
                {t(
                  "Google Authenticator is a product based authenticator by Google that executes two-venture confirmation administrations for verifying clients of any programming applications"
                )}{" "}
                <a
                  href="https://support.google.com/accounts/answer/1066447?hl=en&co=GENIE.Platform=Android"
                  target="_blank"
                  rel="noreferrer"
                  className="text--base"
                >
                  {t("How to setup?")}
                </a>
              </p>
              <div className="play-store-thumb text-center mb-20">
                <img
                  className="mx-auto"
                  src="/frontend/images/element/play-store.png"
                  alt="Google Authenticator"
                  style={{ maxWidth: "180px", objectFit: "contain" }}
                />
              </div>
              <div className="2fa-btn pt-3">
                <a
                  href="https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2"
                  target="_blank"
                  rel="noreferrer"
                  className="btn--base mt-10 w-100"
                >
                  <i className="fab fa-google-play me-1" /> {t("Download For Android")}
                </a>
                <a
                  href="https://apps.apple.com/us/app/google-authenticator/id388497605"
                  target="_blank"
                  rel="noreferrer"
                  className="btn--base mt-10 w-100"
                >
                  <i className="fab fa-apple me-1" /> {t("Download For IOS")}
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={enabled ? t("Disable Google 2FA?") : t("Enable Google 2FA?")}
        description={t("Confirm toggling two-factor authentication for your hospital account.")}
        confirmLabel={enabled ? t("Disable") : t("Enable")}
        danger={enabled}
        loading={loading}
        onConfirm={toggle}
      />
    </div>
  );
}
