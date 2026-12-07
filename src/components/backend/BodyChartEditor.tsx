"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import { toast } from "sonner";

const BODY_TEMPLATES = [
  { label: "Full Body", src: "/dummy-images/body-chart/body_chart_4.png" },
  { label: "Head & Neck", src: "/dummy-images/body-chart/body_chart_7.png" },
  { label: "Torso & Chest", src: "/dummy-images/body-chart/body_chart_8.png" },
  { label: "Skeletal", src: "/dummy-images/body-chart/body_chart_12.png" },
  { label: "Dental / Oral", src: "/dummy-images/body-chart/body_chart_13.png" },
  { label: "Hands & Feet", src: "/dummy-images/body-chart/body_chart_18.png" },
  { label: "Eye Anatomy", src: "/dummy-images/body-chart/eye_section.webp" },
  { label: "Kidney Section", src: "/dummy-images/body-chart/kidyn_section.jpeg" },
  { label: "Muscular System", src: "/dummy-images/body-chart/muscular_system.jpeg" },
  { label: "Skin Structure", src: "/dummy-images/body-chart/skin_structure.jpg" },
];

type ToolMode = "pen" | "circle" | "rect" | "text" | "eraser";

export function BodyChartEditor({
  encounterId,
  defaultWidth = 760,
  defaultHeight = 480,
  onSaved,
}: {
  encounterId: number;
  defaultWidth?: number;
  defaultHeight?: number;
  onSaved: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [templateSrc, setTemplateSrc] = useState(BODY_TEMPLATES[0].src);
  const [tool, setTool] = useState<ToolMode>("pen");
  const [color, setColor] = useState("#E53935");
  const [lineWidth, setLineWidth] = useState(4);
  const [chartName, setChartName] = useState("Body Chart Annotation");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const isDrawing = useRef(false);
  const startPt = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const historyStack = useRef<string[]>([]);
  const snapshotBeforeShape = useRef<ImageData | null>(null);

  const drawBackgroundTemplate = useCallback(
    (src: string) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const scale = Math.min(canvas.width / img.width, canvas.height / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        const x = (canvas.width - w) / 2;
        const y = (canvas.height - h) / 2;
        ctx.drawImage(img, x, y, w, h);
        historyStack.current = [canvas.toDataURL("image/png")];
      };
      img.src = src;
    },
    []
  );

  useEffect(() => {
    drawBackgroundTemplate(templateSrc);
  }, [templateSrc, drawBackgroundTemplate]);

  const getCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const pt = getCoords(e);
    if (tool === "text") {
      const label = window.prompt("Enter annotation label:");
      if (label) {
        ctx.fillStyle = color;
        ctx.font = `bold ${Math.max(14, lineWidth * 4)}px "Inter Tight", sans-serif`;
        ctx.fillText(label, pt.x, pt.y);
        historyStack.current.push(canvas.toDataURL("image/png"));
      }
      return;
    }

    isDrawing.current = true;
    startPt.current = pt;
    if (tool === "circle" || tool === "rect") {
      snapshotBeforeShape.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    } else {
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const pt = getCoords(e);

    ctx.strokeStyle = tool === "eraser" ? "#FFFFFF" : color;
    ctx.lineWidth = tool === "eraser" ? lineWidth * 3 : lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (tool === "pen" || tool === "eraser") {
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    } else if (tool === "rect" && snapshotBeforeShape.current) {
      ctx.putImageData(snapshotBeforeShape.current, 0, 0);
      ctx.strokeRect(startPt.current.x, startPt.current.y, pt.x - startPt.current.x, pt.y - startPt.current.y);
    } else if (tool === "circle" && snapshotBeforeShape.current) {
      ctx.putImageData(snapshotBeforeShape.current, 0, 0);
      const r = Math.hypot(pt.x - startPt.current.x, pt.y - startPt.current.y);
      ctx.beginPath();
      ctx.arc(startPt.current.x, startPt.current.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  const handleMouseUp = () => {
    if (!isDrawing.current) return;
    isDrawing.current = false;
    snapshotBeforeShape.current = null;
    const canvas = canvasRef.current;
    if (canvas) {
      historyStack.current.push(canvas.toDataURL("image/png"));
    }
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || historyStack.current.length <= 1) return;
    historyStack.current.pop();
    const prev = historyStack.current[historyStack.current.length - 1];
    const ctx = canvas.getContext("2d");
    const img = new Image();
    img.onload = () => {
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      ctx?.drawImage(img, 0, 0);
    };
    img.src = prev;
  };

  const handleCustomUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        drawBackgroundTemplate(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSaving(true);
    try {
      const image_base64 = canvas.toDataURL("image/png");
      const res = await fetch(`/api/backend/encounters/${encounterId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_bodychart",
          name: chartName,
          description,
          image_base64,
        }),
      });
      const d = await res.json();
      if (!d.status) {
        toast.error(d.message || "Failed to save body chart.");
        return;
      }
      toast.success("Annotated Body Chart saved to encounter!");
      setDescription("");
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card border shadow-sm">
      <div className="card-header bg-light d-flex flex-wrap align-items-center justify-content-between gap-2 py-2">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <select
            className="form-select form-select-sm"
            style={{ width: 170 }}
            value={templateSrc}
            onChange={(e) => setTemplateSrc(e.target.value)}
          >
            {BODY_TEMPLATES.map((t) => (
              <option key={t.src} value={t.src}>{t.label}</option>
            ))}
          </select>

          <label className="btn btn-sm btn-outline-secondary mb-0">
            <i className="ph ph-upload-simple me-1" /> Custom Image
            <input type="file" accept="image/*" hidden onChange={handleCustomUpload} />
          </label>

          <div className="btn-group btn-group-sm">
            {(
              [
                ["pen", "ph-pencil-simple", "Draw"],
                ["circle", "ph-circle", "Circle"],
                ["rect", "ph-square", "Rectangle"],
                ["text", "ph-text-t", "Text Label"],
                ["eraser", "ph-eraser", "Eraser"],
              ] as const
            ).map(([m, ic, lbl]) => (
              <button
                key={m}
                type="button"
                className={`btn ${tool === m ? "btn-primary" : "btn-outline-primary"}`}
                title={lbl}
                onClick={() => setTool(m)}
              >
                <i className={`ph ${ic}`} />
              </button>
            ))}
          </div>

          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            title="Stroke Color"
            className="form-control form-control-color form-control-sm"
            style={{ width: 34, height: 30 }}
          />
          <input
            type="range"
            min={1}
            max={14}
            value={lineWidth}
            onChange={(e) => setLineWidth(Number(e.target.value))}
            style={{ width: 80 }}
            title="Brush Size"
          />
        </div>

        <div className="d-flex gap-1">
          <button type="button" onClick={handleUndo} className="btn btn-sm btn-outline-secondary">
            <i className="ph ph-arrow-u-up-left me-1" /> Undo
          </button>
          <button
            type="button"
            onClick={() => drawBackgroundTemplate(templateSrc)}
            className="btn btn-sm btn-outline-danger"
          >
            <i className="ph ph-trash me-1" /> Clear
          </button>
        </div>
      </div>

      <div className="card-body text-center bg-white">
        <canvas
          ref={canvasRef}
          width={defaultWidth}
          height={defaultHeight}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          className="border rounded shadow-sm img-fluid"
          style={{ cursor: tool === "text" ? "text" : "crosshair", maxHeight: 480, background: "#fff" }}
        />

        <div className="row g-2 mt-3 text-start">
          <div className="col-md-4">
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Chart Name *"
              value={chartName}
              onChange={(e) => setChartName(e.target.value)}
            />
          </div>
          <div className="col-md-5">
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Clinical description / findings..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="col-md-3">
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="btn btn-primary btn-sm w-100"
            >
              <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Body Chart"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
