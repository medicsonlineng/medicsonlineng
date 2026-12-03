"use client";

interface SlidingSwitchProps {
  checked: boolean;
  onChange: () => void;
  activeLabel?: string;
  inactiveLabel?: string;
  disabled?: boolean;
  fullWidth?: boolean;
}

export default function SlidingSwitch({
  checked,
  onChange,
  activeLabel = "Active",
  inactiveLabel = "Freeze",
  disabled = false,
  fullWidth = false,
}: SlidingSwitchProps) {
  return (
    <div
      className="toggle-container"
      style={{
        display: fullWidth ? "block" : "inline-block",
        width: fullWidth ? "100%" : undefined,
        minWidth: fullWidth ? undefined : "180px",
      }}
    >
      <div
        className={`switch-toggles two ${checked ? "active" : ""}`}
        onClick={() => !disabled && onChange()}
        role="switch"
        aria-checked={checked}
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !disabled) {
            e.preventDefault();
            onChange();
          }
        }}
        style={{
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.6 : 1,
          overflow: "hidden",
        }}
      >
        <input type="hidden" value={checked ? "1" : "0"} />
        <span
          className={`switch ${checked ? "active" : ""}`}
          style={{ whiteSpace: "nowrap", fontSize: "12px", padding: "0 8px" }}
        >
          {activeLabel}
        </span>
        <span
          className={`switch ${!checked ? "active" : ""}`}
          style={{ whiteSpace: "nowrap", fontSize: "12px", padding: "0 8px" }}
        >
          {inactiveLabel}
        </span>
      </div>
    </div>
  );
}
