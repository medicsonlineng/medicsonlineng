"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/shared/I18nContext";

export type OtpResendResult =
  | boolean
  | void
  | { ok: boolean; waitTime?: number };

interface OtpInputsProps {
  length?: number;
  value: string;
  onChange: (val: string) => void;
  onResend?: () => Promise<OtpResendResult>;
  cooldownSeconds?: number;
  initialCooldownSeconds?: number;
  cooldownSync?: { seconds: number; seq: number } | null;
}

export default function OtpInputs({
  length = 6,
  value,
  onChange,
  onResend,
  cooldownSeconds = 60,
  initialCooldownSeconds,
  cooldownSync,
}: OtpInputsProps) {
  const { t } = useI18n();
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const [secondsLeft, setSecondsLeft] = useState(
    initialCooldownSeconds !== undefined ? Math.max(0, initialCooldownSeconds) : cooldownSeconds
  );
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (cooldownSync) {
      setSecondsLeft(Math.max(0, cooldownSync.seconds));
    }
  }, [cooldownSync]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const chars = Array.from({ length }, (_, idx) => value[idx] || "");

  const handleDigit = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      const next = [...chars];
      next[idx] = "";
      onChange(next.join(""));
      return;
    }

    const next = [...chars];
    if (clean.length === 1) {
      next[idx] = clean;
      onChange(next.join(""));
      if (idx + 1 < length) {
        inputsRef.current[idx + 1]?.focus();
      }
      return;
    }

    // Typing into an already-filled single input (length 2) replaces with the newly typed digit
    if (clean.length === 2 && chars[idx] && (clean[0] === chars[idx] || clean[1] === chars[idx])) {
      const typed = clean[0] === chars[idx] ? clean[1] : clean[0];
      next[idx] = typed;
      onChange(next.join(""));
      if (idx + 1 < length) {
        inputsRef.current[idx + 1]?.focus();
      }
      return;
    }

    // Multi-digit paste / autofill
    for (let i = 0; i < clean.length && idx + i < length; i++) {
      next[idx + i] = clean[i];
    }
    onChange(next.join(""));
    const focusIdx = Math.min(idx + clean.length, length - 1);
    inputsRef.current[focusIdx]?.focus();
  };

  const handlePaste = (idx: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    e.preventDefault();
    const startIdx = pasted.length >= length ? 0 : idx;
    const next = [...chars];
    for (let i = 0; i < pasted.length && startIdx + i < length; i++) {
      next[startIdx + i] = pasted[i];
    }
    onChange(next.join(""));
    const focusIdx = Math.min(startIdx + pasted.length, length - 1);
    inputsRef.current[focusIdx]?.focus();
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !chars[idx] && idx > 0) {
      inputsRef.current[idx - 1]?.focus();
    } else if (e.key === "ArrowLeft" && idx > 0) {
      e.preventDefault();
      inputsRef.current[idx - 1]?.focus();
    } else if (e.key === "ArrowRight" && idx + 1 < length) {
      e.preventDefault();
      inputsRef.current[idx + 1]?.focus();
    }
  };

  const triggerResend = async () => {
    if (!onResend || secondsLeft > 0 || resending) return;
    setResending(true);
    try {
      const res = await onResend();
      if (typeof res === "object" && res !== null) {
        if (res.ok) {
          setSecondsLeft(res.waitTime ?? cooldownSeconds);
        } else if (typeof res.waitTime === "number" && res.waitTime > 0) {
          setSecondsLeft(res.waitTime);
        }
      } else if (res !== false) {
        setSecondsLeft(cooldownSeconds);
      }
    } finally {
      setResending(false);
    }
  };

  return (
    <div>
      <div className="d-flex justify-content-center flex-wrap">
        {chars.map((digit, idx) => (
          <input
            key={idx}
            ref={(el) => {
              inputsRef.current[idx] = el;
            }}
            className="otp"
            type="text"
            inputMode="numeric"
            autoComplete={idx === 0 ? "one-time-code" : "off"}
            maxLength={length}
            value={digit}
            onFocus={(e) => e.currentTarget.select()}
            onPaste={(e) => handlePaste(idx, e)}
            onChange={(e) => handleDigit(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            required
          />
        ))}
      </div>
      {onResend && (
        <div className="time-area text-center mt-3">
          {secondsLeft > 0 ? (
            <span className="fs-6">
              {t("You can resend the code after")}{" "}
              <strong id="time">{secondsLeft}s</strong>
            </span>
          ) : (
            <span className="fs-6">
              {t("Didn't get the code?")}{" "}
              <button
                type="button"
                className="btn btn-link text--base fw-bold p-0 align-baseline"
                onClick={triggerResend}
                disabled={resending}
              >
                {resending ? t("Resending...") : t("Resend")}
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
