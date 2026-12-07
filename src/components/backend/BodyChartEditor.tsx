"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import { toast } from "sonner";

const DEFAULT_BODY_TEMPLATES = [
  { label: "Full Body", src: "/dummy-images/body-chart/body_chart_4.png" },
  { label: "Head & Neck", src: "/dummy-images/body-chart/body_chart_7.png" },
  { label: "Torso & Chest", src: "/dummy-images/body-chart/body_chart_8.png" },
  { label: "Skeletal System", src: "/dummy-images/body-chart/body_chart_12.png" },
  { label: "Dental / Oral", src: "/dummy-images/body-chart/body_chart_13.png" },
  { label: "Hands & Feet", src: "/dummy-images/body-chart/body_chart_18.png" },
  { label: "Eye Section", src: "/dummy-images/body_chart/eye_section.webp" },
  { label: "Kidney Section", src: "/dummy-images/body_chart/kidyn_section.jpeg" },
  { label: "Muscular System", src: "/dummy-images/body_chart/muscular_system.jpeg" },
  { label: "Layers of the Skin", src: "/dummy-images/body_chart/skin_structure.jpg" },
];

type ToolMode = "pen" | "circle" | "rect" | "text" | "eraser";

export interface EditingBodyChartItem {
  id: number;
  name: string;
  description?: string;
  image_url: string;
}

function resolveCanvasSafeSrc(src: string): string {
  if (!src) return DEFAULT_BODY_TEMPLATES[0].src;
  if (src.startsWith("/") || src.startsWith("data:")) return src;
  return `/api/media/proxy?url=${encodeURIComponent(src)}`;
}

export function BodyChartEditor({
  encounterId,
  defaultWidth = 760,
  defaultHeight = 480,
  templates = [],
  editingChart = null,
  onCancelEdit,
  onSaved,
}: {
  encounterId: number;
  defaultWidth?: number;
  defaultHeight?: number;
  templates?: Array<{ label: string; src: string }>;
  editingChart?: EditingBodyChartItem | null;
  onCancelEdit?: () => void;
  onSaved: () => void;
}) {
  const mergedTemplates = React.useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ label: string; src: string }> = [];
    for (const t of [...templates, ...DEFAULT_BODY_TEMPLATES]) {
      if (!t.src || seen.has(t.src)) continue;
      seen.add(t.src);
      list.push(t);
    }
    return list;
  }, [templates]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [templateSrc, setTemplateSrc] = useState(mergedTemplates[0]?.src || DEFAULT_BODY_TEMPLATES[0].src);
  const [tool, setTool] = useState<ToolMode>("pen");
  const [color, setColor] = useState("#E53935");
  const [lineWidth, setLineWidth] = useState(4);
  const [chartName, setChartName] = useState("Body Chart Annotation");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingImage, setLoadingImage] = useState(true);

  const isDrawing = useRef(false);
  const startPt = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const historyStack = useRef<string[]>([]);
  const snapshotBeforeShape = useRef<ImageData | null>(null);

  const drawBackgroundTemplate = useCallback((rawSrc: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    setLoadingImage(true);
    const paintBlank = () => {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      historyStack.current = [canvas.toDataURL("image/png")];
      setLoadingImage(false);
    };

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
      try {
        historyStack.current = [canvas.toDataURL("image/png")];
      } catch {
        historyStack.current = [];
      }
      setLoadingImage(false);
    };
    img.onerror = () => {
      if (rawSrc !== DEFAULT_BODY_TEMPLATES[0].src) {
        const fallback = new Image();
        fallback.onload = () => {
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          const scale = Math.min(canvas.width / fallback.width, canvas.height / fallback.height);
          const w = fallback.width * scale;
          const h = fallback.height * scale;
          ctx.drawImage(fallback, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
          historyStack.current = [canvas.toDataURL("image/png")];
          setLoadingImage(false);
        };
        fallback.onerror = paintBlank;
        fallback.src = DEFAULT_BODY_TEMPLATES[0].src;
      } else {
        paintBlank();
      }
    };
    img.src = resolveCanvasSafeSrc(rawSrc);
  }, []);

  useEffect(() => {
    if (editingChart) {
      setChartName(editingChart.name || "Body Chart Annotation");
      setDescription(editingChart.description || "");
      drawBackgroundTemplate(editingChart.image_url);
    } else {
      drawBackgroundTemplate(templateSrc);
    }
  }, [editingChart, templateSrc, drawBackgroundTemplate]);

  const getCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
  };

  const pushHistory = (canvas: HTMLCanvasElement) => {
    try {
      historyStack.current.push(canvas.toDataURL("image/png"));
    } catch {
      // ignore
    }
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
        pushHistory(canvas);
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
    if (canvas) pushHistory(canvas);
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
    if (!chartName.trim()) {
      toast.error("Please enter a chart name.");
      return;
    }
    setSaving(true);
    try {
      const image_base64 = canvas.toDataURL("image/png");
      const res = await fetch(`/api/backend/encounters/${encounterId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: editingChart ? "update_bodychart" : "save_bodychart",
          id: editingChart?.id,
          name: chartName.trim(),
          description,
          image_base64,
        }),
      });
      const d = await res.json();
      if (!d.status) {
        toast.error(d.message || "Failed to save body chart.");
        return;
      }
      toast.success(editingChart ? "Body Chart updated!" : "Annotated Body Chart saved to encounter!");
      setDescription("");
      setChartName("Body Chart Annotation");
      onCancelEdit?.();
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not export body chart.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card border shadow-sm">
      <div className="card-header bg-body-tertiary d-flex flex-wrap align-items-center justify-content-between gap-2 py-2">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <select
            className="form-select form-select-sm"
            style={{ width: 185 }}
            value={templateSrc}
            onChange={(e) => {
              onCancelEdit?.();
              setTemplateSrc(e.target.value);
            }}
          >
            {mergedTemplates.map((t) => (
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
          {editingChart && onCancelEdit && (
            <button type="button" onClick={onCancelEdit} className="btn btn-sm btn-light">
              Cancel Edit
            </button>
          )}
          <button type="button" onClick={handleUndo} className="btn btn-sm btn-outline-secondary">
            <i className="ph ph-arrow-u-up-left me-1" /> Undo
          </button>
          <button
            type="button"
            onClick={() => drawBackgroundTemplate(editingChart ? editingChart.image_url : templateSrc)}
            className="btn btn-sm btn-outline-danger"
          >
            <i className="ph ph-trash me-1" /> Reset Canvas
          </button>
        </div>
      </div>

      <div className="card-body text-center position-relative">
        {loadingImage && (
          <div className="position-absolute top-50 start-50 translate-middle z-2">
            <div className="spinner-border text-primary" />
          </div>
        )}
        <canvas
          ref={canvasRef}
          width={defaultWidth}
          height={defaultHeight}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          className="border rounded shadow-sm img-fluid keep-bg-white"
          style={{ cursor: tool === "text" ? "text" : "crosshair", maxHeight: 480, maxWidth: "100%" }}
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
              className="btn btn-secondary btn-sm w-100"
            >
              <i className="ph ph-floppy-disk me-1" />{" "}
              {saving ? "Saving..." : editingChart ? "Update Body Chart" : "Save Body Chart"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
