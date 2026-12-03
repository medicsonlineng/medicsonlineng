"use client";

import { useState } from "react";

interface TagInputProps {
  tags: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
}

export default function TagInput({
  tags,
  onChange,
  placeholder = "Type tag and press Enter...",
}: TagInputProps) {
  const [draft, setDraft] = useState("");

  const commit = (raw: string) => {
    const parts = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    const next = Array.from(new Set([...tags, ...parts]));
    onChange(next);
    setDraft("");
  };

  return (
    <div
      className="form--control d-flex flex-wrap align-items-center gap-1"
      style={{ height: "auto", minHeight: "44px", padding: "6px 10px" }}
    >
      {tags.map((tag) => (
        <span
          key={tag}
          className="badge badge--primary d-inline-flex align-items-center gap-1"
          style={{ fontSize: "12px", padding: "5px 8px" }}
        >
          <span>{tag}</span>
          <button
            type="button"
            aria-label={`Remove ${tag}`}
            onClick={() => onChange(tags.filter((t) => t !== tag))}
            style={{
              background: "transparent",
              border: "none",
              color: "#fff",
              padding: 0,
              lineHeight: 1,
              cursor: "pointer",
              fontWeight: 700,
            }}
          >
            ×
          </button>
        </span>
      ))}
      <input
        type="text"
        value={draft}
        placeholder={tags.length === 0 ? placeholder : "Add another..."}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            commit(draft);
          } else if (e.key === "Backspace" && !draft && tags.length > 0) {
            onChange(tags.slice(0, -1));
          }
        }}
        onBlur={() => {
          if (draft.trim()) commit(draft);
        }}
        style={{
          border: "none",
          outline: "none",
          background: "transparent",
          flex: "1 1 120px",
          minWidth: "100px",
          fontSize: "13px",
          color: "inherit",
        }}
      />
    </div>
  );
}
