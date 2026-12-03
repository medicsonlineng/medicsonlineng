"use client";

import * as Dialog from "@radix-ui/react-dialog";

interface ConfirmModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
}

export default function ConfirmModal({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = true,
  loading = false,
  onConfirm,
}: ConfirmModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(0,0,0,0.55)",
            zIndex: 9998,
          }}
        />
        <Dialog.Content
          className="white-popup"
          style={{
            position: "fixed",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            backgroundColor: "#ffffff",
            borderRadius: "10px",
            padding: "28px 30px",
            width: "92%",
            maxWidth: "460px",
            zIndex: 9999,
            boxShadow: "0 10px 40px rgba(0,0,0,0.25)",
          }}
        >
          <Dialog.Title style={{ fontSize: "18px", fontWeight: 700, marginBottom: "10px", color: "#343a40" }}>
            {title}
          </Dialog.Title>
          <Dialog.Description style={{ fontSize: "14px", color: "#6e768e", marginBottom: "22px" }}>
            {description}
          </Dialog.Description>
          <div className="d-flex justify-content-end gap-2">
            <button
              type="button"
              className="btn btn--info"
              onClick={() => onOpenChange(false)}
              disabled={loading}
              style={{ padding: "8px 18px", borderRadius: "5px", border: "none", color: "#fff" }}
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              className={danger ? "btn btn--danger" : "btn btn--base"}
              onClick={onConfirm}
              disabled={loading}
              style={{ padding: "8px 18px", borderRadius: "5px", border: "none", color: "#fff" }}
            >
              {loading ? "Processing..." : confirmLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
