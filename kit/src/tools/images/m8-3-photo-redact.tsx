import { useCallback, useEffect, useRef, useState } from "react";
import {
  FlipHorizontal,
  FlipVertical,
  Redo2,
  RotateCw,
  Undo2,
} from "lucide-react";
import {
  clamp,
  DEFAULT_PHOTO_ADJUSTMENTS,
  renderPhotoStudioToCanvas,
  type ImageExportFormat,
  type PhotoAdjustments,
  type PhotoBrushStroke,
  type PhotoTextAnnotation,
} from "../../engines/image-studio";
import { useToolShell } from "../../components/shell/ToolShell";
import {
  EmptyImageDropPrompt,
  exportCanvasDownload,
  ImageUploadBar,
  useImageInput,
} from "./m8-3-shared";

interface PhotoHistorySnapshot {
  adj: PhotoAdjustments;
  strokes: PhotoBrushStroke[];
  texts: PhotoTextAnnotation[];
}

function cloneSnapshot(s: PhotoHistorySnapshot): PhotoHistorySnapshot {
  return {
    adj: { ...s.adj, crop: { ...s.adj.crop } },
    strokes: s.strokes.map((st) => ({
      ...st,
      points: st.points.map((p) => ({ ...p })),
    })),
    texts: s.texts.map((t) => ({ ...t })),
  };
}

export function PhotoEditorTool({
  initialFile,
  onClearInitialFile,
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const imgState = useImageInput(initialFile, onClearInitialFile, "photo");
  const [adj, setAdj] = useState<PhotoAdjustments>(DEFAULT_PHOTO_ADJUSTMENTS);
  const [strokes, setStrokes] = useState<PhotoBrushStroke[]>([]);
  const [texts, setTexts] = useState<PhotoTextAnnotation[]>([]);
  const [history, setHistory] = useState<PhotoHistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<PhotoHistorySnapshot[]>([]);

  const [mode, setMode] = useState<
    "adjust" | "brush" | "text" | "crop" | "layers" | "filters"
  >("adjust");
  const [brushColor, setBrushColor] = useState("#ff5c8a");
  const [brushSize, setBrushSize] = useState(8);
  const [draftText, setDraftText] = useState("NimKit Note");
  const [textColor, setTextColor] = useState("#111111");
  const [textBg, setTextBg] = useState("#ffd84d");
  const [textSize, setTextSize] = useState(32);
  const [format, setFormat] = useState<ImageExportFormat>("image/png");
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const drawingStrokeRef = useRef<PhotoBrushStroke | null>(null);

  const pushHistory = useCallback(
    (
      nextAdj: PhotoAdjustments,
      nextStrokes: PhotoBrushStroke[],
      nextTexts: PhotoTextAnnotation[],
    ) => {
      setHistory((prev) => [
        ...prev.slice(-24),
        cloneSnapshot({ adj, strokes, texts }),
      ]);
      setRedoStack([]);
      setAdj(nextAdj);
      setStrokes(nextStrokes);
      setTexts(nextTexts);
    },
    [adj, strokes, texts],
  );

  const [active, select] = useState(0);
  const [issue, show] = useState("");
  const layers = adj.layers || [];
  const selected = layers[active];
  const updateLayers = (layers) =>
    pushHistory({ ...adj, layers }, strokes, texts);
  const updateLayer = (props) =>
    updateLayers(layers.map((l, i) => (i === active ? { ...l, ...props } : l)));
  const moveLayer = (delta) => {
    const a = layers.slice(),
      next = active + delta;
    [a[next], a[active]] = [a[active], a[next]];
    select(next);
    updateLayers(a);
  };
  const drag = useRef(null);
  useEffect(() => {
    setAdj(DEFAULT_PHOTO_ADJUSTMENTS);
    setStrokes([]);
    setTexts([]);
    setHistory([]);
    setRedoStack([]);
    select(0);
    show("");
  }, [imgState.img]);
  const addLayer = async (file) => {
    if (!file) return;
    try {
      const img = await createImageBitmap(file);
      if (img.width * img.height > 20000000) {
        img.close();
        throw Error("Choose a layer smaller than 20 megapixels.");
      }
      const l = {
        img,
        name: file.name,
        x: 0.5,
        y: 0.5,
        width: 0.35,
        opacity: 1,
      };
      select(layers.length);
      updateLayers([...layers, l]);
      show("");
    } catch (e) {
      show(e.message);
    }
  };
  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setRedoStack((r) => [...r, cloneSnapshot({ adj, strokes, texts })]);
    setHistory((h) => h.slice(0, -1));
    setAdj(prev.adj);
    setStrokes(prev.strokes);
    setTexts(prev.texts);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setHistory((h) => [...h, cloneSnapshot({ adj, strokes, texts })]);
    setRedoStack((r) => r.slice(0, -1));
    setAdj(next.adj);
    setStrokes(next.strokes);
    setTexts(next.texts);
  };

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !imgState.img) return;
    const rendered = renderPhotoStudioToCanvas(
      imgState.img,
      adj,
      strokes,
      texts,
    );
    canvas.width = rendered.width;
    canvas.height = rendered.height;
    const ctx = canvas.getContext("2d");
    ctx?.drawImage(rendered, 0, 0);
    setStatusText(
      `Photo Studio: ${rendered.width} × ${rendered.height}px · ${strokes.length} strokes · ${texts.length} labels`,
    );
  }, [imgState.img, adj, strokes, texts, setStatusText]);

  const getNormalizedCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1),
      y: clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1),
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!imgState.img) return;
    const pt = getNormalizedCoords(e);
    if (mode === "layers" && selected) {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = selected;
      updateLayer(pt);
      return;
    }
    if (mode === "brush") {
      e.currentTarget.setPointerCapture(e.pointerId);
      const active: PhotoBrushStroke = {
        id: `${Date.now()}`,
        color: brushColor,
        size: brushSize,
        points: [pt],
      };
      drawingStrokeRef.current = active;
      setHistory((prev) => [
        ...prev.slice(-24),
        cloneSnapshot({ adj, strokes, texts }),
      ]);
      setRedoStack([]);
      setStrokes((prev) => [...prev, active]);
    } else if (mode === "text" && draftText.trim()) {
      const nextText: PhotoTextAnnotation = {
        id: `${Date.now()}`,
        text: draftText.trim(),
        x: pt.x,
        y: pt.y,
        size: textSize,
        color: textColor,
        bgColor: textBg,
      };
      pushHistory(adj, strokes, [...texts, nextText]);
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode === "layers" && drag.current) {
      const pt = getNormalizedCoords(e);
      setAdj((prev) => ({
        ...prev,
        layers: prev.layers?.map((l, i) =>
          i === active ? { ...l, ...pt } : l,
        ),
      }));
      return;
    }
    if (mode !== "brush" || !drawingStrokeRef.current) return;
    const pt = getNormalizedCoords(e);
    drawingStrokeRef.current.points.push(pt);
    setStrokes((prev) => [
      ...prev.slice(0, -1),
      { ...drawingStrokeRef.current! },
    ]);
  };

  const onPointerUp = () => {
    drag.current = null;
    drawingStrokeRef.current = null;
  };

  const handleDownload = async () => {
    if (!imgState.img) return;
    const rendered = renderPhotoStudioToCanvas(
      imgState.img,
      adj,
      strokes,
      texts,
    );
    await exportCanvasDownload(rendered, `${imgState.fileName}-edited`, format);
  };

  return (
    <div className="space-y-4">
      {imgState.img && (
        <ImageUploadBar
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample("photo")}
          hasImage={Boolean(imgState.img)}
          dimensionsLabel={
            imgState.img ? `${imgState.width}×${imgState.height}` : undefined
          }
          format={format}
          onFormatChange={setFormat}
          onDownload={handleDownload}
          downloadLabel="Export Photo"
          extraActions={
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleUndo}
                disabled={history.length === 0}
                aria-label="Undo"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                style={{ borderRadius: "var(--radius-sm)" }}
              >
                <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Undo</span>
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                aria-label="Redo"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                style={{ borderRadius: "var(--radius-sm)" }}
              >
                <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Redo</span>
              </button>
            </div>
          }
        />
      )}
      {imgState.error && <p role="alert">{imgState.error}</p>}
      {!imgState.img ? (
        <EmptyImageDropPrompt
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample("photo")}
          title="Drop a photo to edit"
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4">
          <div
            data-testid="photo-editor-stage"
            className="p-4 bg-[var(--bg-subtle)] jk-surface flex items-center justify-center min-h-[360px]"
          >
            <canvas
              ref={previewCanvasRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className="touch-none max-w-full max-h-[540px] object-contain border-2 border-[#111111] bg-white"
              style={{
                cursor:
                  mode === "brush"
                    ? "crosshair"
                    : mode === "text"
                      ? "text"
                      : "default",
              }}
            />
          </div>

          <aside className="p-4 bg-[var(--surface)] jk-surface space-y-4">
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  "adjust",
                  "crop",
                  "brush",
                  "text",
                  "layers",
                  "filters",
                ] as const
              ).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setMode(tab)}
                  className={`py-1.5 text-xs font-extrabold uppercase cursor-pointer ${
                    mode === tab
                      ? "bg-[var(--accent-yellow)] text-[#111111]"
                      : "bg-[var(--bg-subtle)]"
                  }`}
                  style={{
                    border: "var(--border)",
                    borderRadius: "var(--radius-sm)",
                  }}
                >
                  {tab}
                </button>
              ))}
            </div>

            {mode === "filters" && (
              <div className="grid grid-cols-2 gap-2">
                {Object.entries({
                  Original: "",
                  Mono: "grayscale(1)",
                  Sepia: "sepia(1)",
                  Cool: "hue-rotate(18deg) saturate(1.12)",
                  Warm: "sepia(.35) saturate(1.25)",
                  Fade: "contrast(.85) brightness(1.12)",
                  Vivid: "saturate(1.65) contrast(1.1)",
                  Invert: "invert(1)",
                }).map(([name, filter]) => (
                  <button
                    key={name}
                    className="nk-button"
                    aria-pressed={(adj.filter || "") === filter}
                    onClick={() =>
                      pushHistory({ ...adj, filter }, strokes, texts)
                    }
                  >
                    {name}
                  </button>
                ))}
                <label className="col-span-2">
                  Hue {adj.hue || 0}°
                  <input
                    className="w-full"
                    type="range"
                    min="-180"
                    max="180"
                    value={adj.hue || 0}
                    onChange={(e) =>
                      pushHistory(
                        { ...adj, hue: +e.target.value },
                        strokes,
                        texts,
                      )
                    }
                  />
                </label>
                <label className="col-span-2">
                  Straighten {adj.angle || 0}°
                  <input
                    className="w-full"
                    type="range"
                    min="-45"
                    max="45"
                    value={adj.angle || 0}
                    onChange={(e) =>
                      pushHistory(
                        { ...adj, angle: +e.target.value },
                        strokes,
                        texts,
                      )
                    }
                  />
                </label>
              </div>
            )}
            {mode === "layers" && (
              <div className="space-y-3 text-sm">
                <label className="nk-button cursor-pointer">
                  Add image layer
                  <input
                    hidden
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      void addLayer(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                <p>{issue || "Select a layer, then drag it on the photo."}</p>
                {layers.map((l, i) => (
                  <button
                    key={i}
                    className="nk-button truncate max-w-full"
                    aria-pressed={i === active}
                    onClick={() => select(i)}
                  >
                    {i + 1}. {l.name}
                  </button>
                ))}
                {selected && (
                  <>
                    <label className="block">
                      Width {Math.round(selected.width * 100)}%
                      <input
                        className="w-full"
                        type="range"
                        min={1}
                        max={160}
                        value={selected.width * 100}
                        onChange={(e) =>
                          updateLayer({ width: +e.target.value / 100 })
                        }
                      />
                    </label>
                    <label className="block">
                      Opacity {Math.round(selected.opacity * 100)}%
                      <input
                        className="w-full"
                        type="range"
                        min={0}
                        max={100}
                        value={selected.opacity * 100}
                        onChange={(e) =>
                          updateLayer({ opacity: +e.target.value / 100 })
                        }
                      />
                    </label>
                    <div className="nk-row">
                      <button
                        className="nk-button"
                        disabled={active === 0}
                        onClick={() => moveLayer(-1)}
                      >
                        Lower
                      </button>
                      <button
                        className="nk-button"
                        disabled={active === layers.length - 1}
                        onClick={() => moveLayer(1)}
                      >
                        Raise
                      </button>
                      <button
                        className="nk-button"
                        onClick={() => {
                          updateLayers(layers.filter((_, i) => i !== active));
                          select(0);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
            {mode === "adjust" && (
              <div className="space-y-3 text-xs">
                <label className="block space-y-1">
                  <span className="font-bold flex justify-between">
                    <span>Brightness</span>
                    <span>{adj.brightness}%</span>
                  </span>
                  <input
                    aria-label="Brightness"
                    type="range"
                    min={20}
                    max={200}
                    value={adj.brightness}
                    onChange={(e) =>
                      pushHistory(
                        { ...adj, brightness: Number(e.target.value) },
                        strokes,
                        texts,
                      )
                    }
                    className="w-full"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold flex justify-between">
                    <span>Contrast</span>
                    <span>{adj.contrast}%</span>
                  </span>
                  <input
                    aria-label="Contrast"
                    type="range"
                    min={20}
                    max={200}
                    value={adj.contrast}
                    onChange={(e) =>
                      pushHistory(
                        { ...adj, contrast: Number(e.target.value) },
                        strokes,
                        texts,
                      )
                    }
                    className="w-full"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold flex justify-between">
                    <span>Saturation</span>
                    <span>{adj.saturation}%</span>
                  </span>
                  <input
                    aria-label="Saturation"
                    type="range"
                    min={0}
                    max={200}
                    value={adj.saturation}
                    onChange={(e) =>
                      pushHistory(
                        { ...adj, saturation: Number(e.target.value) },
                        strokes,
                        texts,
                      )
                    }
                    className="w-full"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold flex justify-between">
                    <span>Blur</span>
                    <span>{adj.blur}px</span>
                  </span>
                  <input
                    aria-label="Blur"
                    type="range"
                    min={0}
                    max={15}
                    value={adj.blur}
                    onChange={(e) =>
                      pushHistory(
                        { ...adj, blur: Number(e.target.value) },
                        strokes,
                        texts,
                      )
                    }
                    className="w-full"
                  />
                </label>
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      pushHistory(
                        {
                          ...adj,
                          rotation: ((adj.rotation + 90) % 360) as
                            0 | 90 | 180 | 270,
                        },
                        strokes,
                        texts,
                      )
                    }
                    className="inline-flex items-center justify-center gap-1 py-1.5 font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                    style={{ borderRadius: "var(--radius-sm)" }}
                  >
                    <RotateCw className="w-3.5 h-3.5" aria-hidden="true" /> 90°
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      pushHistory({ ...adj, flipH: !adj.flipH }, strokes, texts)
                    }
                    className="inline-flex items-center justify-center gap-1 py-1.5 font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                    style={{ borderRadius: "var(--radius-sm)" }}
                  >
                    <FlipHorizontal
                      className="w-3.5 h-3.5"
                      aria-hidden="true"
                    />{" "}
                    Flip H
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      pushHistory({ ...adj, flipV: !adj.flipV }, strokes, texts)
                    }
                    className="inline-flex items-center justify-center gap-1 py-1.5 font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                    style={{ borderRadius: "var(--radius-sm)" }}
                  >
                    <FlipVertical className="w-3.5 h-3.5" aria-hidden="true" />{" "}
                    Flip V
                  </button>
                </div>
              </div>
            )}

            {mode === "crop" && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      pushHistory(
                        { ...adj, crop: { x: 0, y: 0, w: 1, h: 1 } },
                        strokes,
                        texts,
                      )
                    }
                    className="py-1.5 font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                    style={{ borderRadius: "var(--radius-sm)" }}
                  >
                    Full (Reset)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      pushHistory(
                        { ...adj, crop: { x: 0.1, y: 0.1, w: 0.8, h: 0.8 } },
                        strokes,
                        texts,
                      )
                    }
                    className="py-1.5 font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                    style={{ borderRadius: "var(--radius-sm)" }}
                  >
                    Center 80%
                  </button>
                </div>
                {(["x", "y", "w", "h"] as const).map((field) => (
                  <label key={field} className="block space-y-1">
                    <span className="font-bold uppercase">
                      Crop {field}: {Math.round(adj.crop[field] * 100)}%
                    </span>
                    <input
                      type="range"
                      min={field === "w" || field === "h" ? 10 : 0}
                      max={100}
                      value={Math.round(adj.crop[field] * 100)}
                      onChange={(e) => {
                        const v = Number(e.target.value) / 100;
                        const nextCrop = { ...adj.crop, [field]: v };
                        nextCrop.w = clamp(nextCrop.w, 0.1, 1 - nextCrop.x);
                        nextCrop.h = clamp(nextCrop.h, 0.1, 1 - nextCrop.y);
                        pushHistory({ ...adj, crop: nextCrop }, strokes, texts);
                      }}
                      className="w-full"
                    />
                  </label>
                ))}
              </div>
            )}

            {mode === "brush" && (
              <div className="space-y-3 text-xs">
                <p className="text-[var(--ink-muted)]">
                  Click and drag directly on the canvas to paint.
                </p>
                <label className="flex items-center justify-between font-bold">
                  <span>Brush Color</span>
                  <input
                    type="color"
                    value={brushColor}
                    onChange={(e) => setBrushColor(e.target.value)}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold">Brush Size ({brushSize}px)</span>
                  <input
                    type="range"
                    min={2}
                    max={40}
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
              </div>
            )}

            {mode === "text" && (
              <div className="space-y-3 text-xs">
                <p className="text-[var(--ink-muted)]">
                  Enter text below, then click on the canvas to place it.
                </p>
                <input
                  aria-label="Annotation text"
                  type="text"
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  className="jk-input text-xs"
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 font-bold">
                    <span>Text</span>
                    <input
                      type="color"
                      value={textColor}
                      onChange={(e) => setTextColor(e.target.value)}
                    />
                  </label>
                  <label className="flex items-center gap-1.5 font-bold">
                    <span>Badge</span>
                    <input
                      type="color"
                      value={textBg}
                      onChange={(e) => setTextBg(e.target.value)}
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="font-bold">Font Size ({textSize}px)</span>
                  <input
                    type="range"
                    min={14}
                    max={80}
                    value={textSize}
                    onChange={(e) => setTextSize(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
              </div>
            )}

            <button
              type="button"
              onClick={() => pushHistory(DEFAULT_PHOTO_ADJUSTMENTS, [], [])}
              className="w-full py-1.5 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: "var(--radius-sm)" }}
            >
              Reset All Edits
            </button>
          </aside>
        </div>
      )}
    </div>
  );
}
