"use client";

import { useEffect } from "react";

interface AdminModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  size?: "md" | "lg" | "xl";
  children: React.ReactNode;
}

export default function AdminModal({
  open,
  onClose,
  title,
  size = "lg",
  children,
}: AdminModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  const maxW = size === "md" ? "520px" : size === "xl" ? "960px" : "740px";

  return (
    <div
      className="admin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1080,
        backgroundColor: "rgba(32, 36, 48, 0.65)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        overflowY: "auto",
      }}
    >
      <div
        className="white-popup custom-card bg-white rounded shadow-lg w-100"
        style={{
          maxWidth: maxW,
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <div
          className="card-header modal-header d-flex justify-content-between align-items-center px-4 py-3 border-bottom"
          style={{ flexShrink: 0 }}
        >
          <h5 className="title mb-0">{title}</h5>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="btn btn-sm border-0 bg-transparent text-secondary fs-5 lh-1 p-1"
            style={{ color: "inherit" }}
          >
            <i className="las la-times" />
          </button>
        </div>
        <div
          className="card-body p-4"
          style={{ overflowY: "auto", flex: "1 1 auto" }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
