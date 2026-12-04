"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useI18n } from "@/components/shared/I18nContext";
import { getBookingStatusInfo } from "@/lib/constants";

interface WithdrawLog {
  _id: string;
  trx_id: string;
  request_amount: number;
  request_currency: string;
  total_charge: number;
  total_payable: number;
  receive_amount: number;
  payment_currency: string;
  exchange_rate?: number;
  status: number;
  reject_reason?: string;
  payment_gateway_currency_id?: { name?: string };
  createdAt: string;
}

const PAGE_SIZE = 10;

export default function HospitalWithdrawLogsPage() {
  const { t } = useI18n();
  const [logs, setLogs] = useState<WithdrawLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  useEffect(() => {
    fetch("/api/hospitals/withdraw")
      .then((r) => r.json())
      .then((j) => {
        const list: WithdrawLog[] = j?.data?.logs || [];
        setLogs(list);
        if (list[0]?._id) setOpenId(list[0]._id);
      })
      .finally(() => setLoading(false));
  }, []);

  const totalPages = Math.max(1, Math.ceil(logs.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = logs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="dashboard-list-area mt-10">
      <div className="dashboard-header-wrapper d-flex justify-content-between align-items-center mb-3">
        <h4 className="title mb-0">{t("Withdraw Money Logs")}</h4>
        <Link href="/hospitals/withdraw-money" className="btn--base" style={{ padding: "6px 14px", fontSize: "12px" }}>
          <i className="las la-arrow-left me-1" /> {t("Back to Withdraw Money")}
        </Link>
      </div>

      <div className="dashboard-list-wrapper">
        {loading ? (
          <div className="dashboard-list-item-wrapper p-4 text-center text-muted">{t("Loading...")}</div>
        ) : pageItems.length === 0 ? (
          <div className="dashboard-list-item-wrapper">
            <div className="alert alert-primary text-center mb-0">{t("No Record Found!")}</div>
          </div>
        ) : (
          pageItems.map((l) => {
            const badge = getBookingStatusInfo(l.status);
            const isOpen = openId === l._id;
            return (
              <div key={l._id} className={`dashboard-list-item-wrapper ${isOpen ? "active show" : ""}`}>
                <div
                  className="dashboard-list-item sent"
                  onClick={() => setOpenId(isOpen ? null : l._id)}
                >
                  <div className="dashboard-list-left">
                    <div className="dashboard-list-user-wrapper">
                      <div className="dashboard-list-user-icon">
                        <i className="las la-arrow-up" />
                      </div>
                      <div className="dashboard-list-user-content">
                        <h4 className="title">
                          {t("Withdraw Money via")} {l.payment_gateway_currency_id?.name || "Manual"}
                        </h4>
                        <span className={badge.class}>{badge.value}</span>
                      </div>
                    </div>
                  </div>
                  <div className="dashboard-list-right">
                    <h4 className="main-money text--base">
                      {Number(l.request_amount).toFixed(2)} {l.request_currency}
                    </h4>
                    <h6 className="sub-money text-muted">
                      {Number(l.receive_amount).toFixed(2)} {l.payment_currency}
                    </h6>
                  </div>
                </div>

                {isOpen && (
                  <div className="preview-list-wrapper" style={{ display: "block" }}>
                    {[
                      ["las la-hashtag", t("Transaction ID"), l.trx_id],
                      ["las la-exchange-alt", t("Exchange Rate"), `1 ${l.request_currency} = ${Number(l.exchange_rate || 1).toFixed(4)} ${l.payment_currency}`],
                      ["las la-battery-half", t("Fees & Charges"), `${Number(l.total_charge).toFixed(2)} ${l.request_currency}`],
                      ["las la-wallet", t("Total Payable"), `${Number(l.total_payable).toFixed(2)} ${l.request_currency}`],
                      ["las la-clock", t("Time & Date"), new Date(l.createdAt).toLocaleString()],
                      ...(l.reject_reason ? [["las la-exclamation-triangle", t("Reject Reason"), l.reject_reason]] : []),
                    ].map(([icon, k, v]) => (
                      <div key={k} className="preview-list-item">
                        <div className="preview-list-left">
                          <div className="preview-list-user-wrapper">
                            <div className="preview-list-user-icon">
                              <i className={icon} />
                            </div>
                            <div className="preview-list-user-content">
                              <span>{k}</span>
                            </div>
                          </div>
                        </div>
                        <div className="preview-list-right">
                          <span>{v}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {totalPages > 1 && (
        <div className="d-flex justify-content-between align-items-center mt-3">
          <span className="small text-muted">
            Page {safePage} / {totalPages}
          </span>
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn-cancel"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              {t("Previous")}
            </button>
            <button
              type="button"
              className="btn--base"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              {t("Next")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
