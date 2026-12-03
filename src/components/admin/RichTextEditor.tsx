"use client";

import { useEffect, useRef, useState } from "react";

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
}

export default function RichTextEditor({
  value,
  onChange,
  placeholder = "Write description here...",
  minHeight = 200,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const [sourceMode, setSourceMode] = useState(false);

  useEffect(() => {
    if (!sourceMode && editorRef.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value || "";
    }
  }, [value, sourceMode]);

  const exec = (cmd: string, arg?: string) => {
    if (sourceMode) return;
    editorRef.current?.focus();
    document.execCommand(cmd, false, arg);
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const insertLink = () => {
    if (sourceMode) return;
    const url = window.prompt("Enter URL (https://...):");
    if (url && url.trim()) {
      exec("createLink", url.trim());
    }
  };

  return (
    <div className="rte-wrapper border rounded overflow-hidden">
      <div
        className="rte-toolbar d-flex flex-wrap align-items-center gap-1 p-2 border-bottom bg-light"
        style={{ fontSize: "13px" }}
      >
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary py-1 px-2"
          title="Bold"
          disabled={sourceMode}
          onClick={() => exec("bold")}
        >
          <i className="las la-bold" />
        </button>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary py-1 px-2"
          title="Italic"
          disabled={sourceMode}
          onClick={() => exec("italic")}
        >
          <i className="las la-italic" />
        </button>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary py-1 px-2"
          title="Underline"
          disabled={sourceMode}
          onClick={() => exec("underline")}
        >
          <i className="las la-underline" />
        </button>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary py-1 px-2"
          title="Heading 2"
          disabled={sourceMode}
          onClick={() => exec("formatBlock", "H2")}
        >
          H2
        </button>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary py-1 px-2"
          title="Heading 3"
          disabled={sourceMode}
          onClick={() => exec("formatBlock", "H3")}
        >
          H3
        </button>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary py-1 px-2"
          title="Paragraph"
          disabled={sourceMode}
          onClick={() => exec("formatBlock", "P")}
        >
          P
        </button>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary py-1 px-2"
          title="Bullet List"
          disabled={sourceMode}
          onClick={() => exec("insertUnorderedList")}
        >
          <i className="las la-list-ul" />
        </button>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary py-1 px-2"
          title="Numbered List"
          disabled={sourceMode}
          onClick={() => exec("insertOrderedList")}
        >
          <i className="las la-list-ol" />
        </button>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary py-1 px-2"
          title="Insert Link"
          disabled={sourceMode}
          onClick={insertLink}
        >
          <i className="las la-link" />
        </button>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary py-1 px-2"
          title="Clear Formatting"
          disabled={sourceMode}
          onClick={() => exec("removeFormat")}
        >
          <i className="las la-eraser" />
        </button>
        <button
          type="button"
          className={`btn btn-sm py-1 px-2 ms-auto ${
            sourceMode ? "btn--base text-white" : "btn-outline-secondary"
          }`}
          title="Toggle HTML Source"
          onClick={() => setSourceMode((v) => !v)}
        >
          <i className="las la-code me-1" />
          {sourceMode ? "Visual" : "HTML"}
        </button>
      </div>

      {sourceMode ? (
        <textarea
          className="form--control border-0 rounded-0 font-monospace"
          style={{ minHeight: `${minHeight}px`, fontSize: "13px" }}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          data-placeholder={placeholder}
          onInput={(e) => onChange(e.currentTarget.innerHTML)}
          className="rte-editable p-3"
          style={{
            minHeight: `${minHeight}px`,
            maxHeight: "420px",
            overflowY: "auto",
            outline: "none",
            fontSize: "14px",
            lineHeight: 1.6,
          }}
        />
      )}
    </div>
  );
}
