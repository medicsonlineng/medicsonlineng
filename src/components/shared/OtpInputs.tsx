"use client";

import { useEffect, useRef, useState } from "react";

interface OtpInputsProps {
  length?: number;
  value: string;
  onChange: (val: string) => void;
  onResend?: () => Promise<boolean | void>;
  cooldownSeconds?: number;
}

export default function OtpInputs({
  length = 6,
  value,
  onChange,
  onResend,
  cooldownSeconds = 60,
}: OtpInputsProps) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const [secondsLeft, setSecondsLeft] = useState(cooldownSeconds);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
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
    for (let i = 0; i < clean.length && idx + i < length; i++) {
      next[idx + i] = clean[i];
    }
    onChange(next.join(""));
    const focusIdx = Math.min(idx + clean.length, length - 1);
    inputsRef.current[focusIdx]?.focus();
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !chars[idx] && idx > 0) {
      inputsRef.current[idx - 1]?.focus();
    }
  };

  const triggerResend = async () => {
    if (!onResend || secondsLeft > 0 || resending) return;
    setResending(true);
    try {
      const ok = await onResend();
      if (ok !== false) {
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
            maxLength={6}
            value={digit}
            onChange={(e) => handleDigit(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            required
          />
        ))}
      </div>
      {onResend && (
        <div className="text-center mt-3">
          {secondsLeft > 0 ? (
            <span className="fs-6">
              You can resend the code in <strong id="time">{secondsLeft}s</strong>
            </span>
          ) : (
            <button
              type="button"
              className="btn btn-link text--base fw-bold p-0"
              onClick={triggerResend}
              disabled={resending}
            >
              {resending ? "Resending..." : "Resend Code"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
