import { useRef, useState } from "react";
import {
  Plus,
  LayoutGrid,
  Mail,
  FolderOpen,
  ClipboardPaste,
} from "lucide-react";
import { useT } from "../../i18n";
import { useFavorites } from "../../state/favorites-recents";
import {
  CATEGORY_METAS,
  getAllTools,
  getToolsByCategory,
  getToolBySlug,
} from "../../tools/registry";
import { Cards, Categories } from "./Directory";
import { FileHistory } from "./FileHistory";
const quick = [
  "photo-editor",
  "image-compress",
  "image-convert",
  "pdf-merge",
  "pdf-split",
  "pdf-compress",
  "csv-studio",
  "json-formatter",
  "password-generator",
  "unit-converter",
  "zip-create",
  "word-counter",
];
const common = [
  "png-to-jpg",
  "jpg-to-png",
  "webp-to-jpg",
  "webp-to-png",
  "remove-background",
  "pdf-to-jpg",
  "pdf-sign",
  "pdf-protect",
  "image-watermark",
  "pdf-to-text",
  "svg-to-png",
  "pdf-editor",
];
export function HomePage({ onNavigate: go, onFilePicked, onTriggerPaste }) {
  const { t, toolMeta } = useT(),
    stars = useFavorites(),
    [over, hover] = useState(false),
    input = useRef<HTMLInputElement>(null);
  const hits = JSON.parse(localStorage.getItem("jk_hits") || "{}"),
    all = getAllTools();
  const ranked = Object.keys(hits)
    .filter((x) => getToolBySlug(x))
    .sort((a, b) => hits[b] - hits[a])
    .slice(0, 20);
  return (
    <div className="nk-home">
      <section className="nk-hero">
        <div className="nk-head">
          <div className="nk-local">
            <span />
            {t("home.eyebrow")}
          </div>
          <h1>
            <strong>NimKit.</strong>
            {t("home.headlinePart1")}
            <small>
              {t("home.headlinePart2")}{" "}
              <mark>{t("home.headlineHighlight")}</mark>
            </small>
          </h1>
          <p>
            {t("home.subcopyPrefix")} <b>{t("home.subcopyBold")}</b>{" "}
            {t("home.subcopySuffix")}
          </p>
          <p className="nk-sub">
            {all.length} free tools to edit photos, sign PDFs, clean data and
            write code. No account or installation required.
          </p>
          <div className="nk-row">
            <button className="nk-button yellow" onClick={() => go("/tools/")}>
              <LayoutGrid size={17} /> All {all.length} tools
            </button>
            <button className="nk-button" onClick={() => go("/contact/")}>
              <Mail size={17} />
              {t("nav.contact")}
            </button>
          </div>
        </div>
        <div
          className="nk-drop"
          data-over={over}
          onDragOver={(e) => {
            e.preventDefault();
            hover(true);
          }}
          onDragLeave={() => hover(false)}
          onDrop={(e) => {
            e.preventDefault();
            hover(false);
            if (e.dataTransfer.files[0])
              onFilePicked(e.dataTransfer.files[0], "drop");
          }}
        >
          <input
            type="file"
            hidden
            ref={input}
            onChange={(e) => {
              if (e.target.files?.[0]) onFilePicked(e.target.files[0], "pick");
              e.target.value = "";
            }}
          />
          <div className="nk-row">
            <button
              className="nk-plus"
              onClick={() => input.current?.click()}
              aria-label="Pick a file"
            >
              <Plus size={39} strokeWidth={2.7} />
            </button>
            <small>{t("home.dropBadge")}</small>
          </div>
          <h2>{t("home.dropTitle")}</h2>
          <p>{t("home.dropSubtitle")}</p>
          <div className="nk-types">
            {[
              "Image",
              "PDF",
              "CSV",
              "JSON",
              "ZIP",
              "Text",
              "Audio",
              "Video",
              "SVG",
              "Font",
            ].map((x) => (
              <span key={x}>{x}</span>
            ))}
          </div>
          <div className="nk-row">
            <button
              className="nk-button dark"
              onClick={() => input.current?.click()}
            >
              <FolderOpen size={18} />
              {t("home.chooseFile")}
            </button>
            <button className="nk-button" onClick={onTriggerPaste}>
              <ClipboardPaste size={16} />
              {t("home.pasteBtn")} <kbd>Ctrl V</kbd>
            </button>
          </div>
          <div className="nk-local">
            <span />
            Files open on this device
          </div>
        </div>
      </section>
      <Categories go={go} />
      <section>
        <h2>Quick actions</h2>
        <Cards compact items={quick} go={go} />
      </section>
      <div className="nk-pair">
        <section>
          <h2>
            Recent files <button onClick={() => go("/recent/")}>All →</button>
          </h2>
          <FileHistory short />
        </section>
        <section>
          <h2>
            Your tools{" "}
            <button onClick={() => go("/favorites/")}>
              {t("nav.favorites")} →
            </button>
          </h2>
          {stars.length ? (
            <Cards compact items={stars.slice(0, 6)} go={go} />
          ) : (
            <div className="nk-empty">
              <b>Pin your favorites</b>
              <p>Use the star beside a tool to save it here.</p>
            </div>
          )}
        </section>
      </div>
      {ranked.length > 0 && (
        <section>
          <h2>
            Most used <small>On this device</small>
          </h2>
          <div className="nk-ranked">
            {ranked.map((id, i) => (
              <button key={id} onClick={() => go("/tools/" + id + "/")}>
                <small>{String(i + 1).padStart(2, "0")}</small>
                {toolMeta(id).name}
              </button>
            ))}
          </div>
        </section>
      )}
      <section>
        <h2>Popular conversions</h2>
        <Cards compact items={common} go={go} />
      </section>
      <section>
        <h2>
          Browse {all.length} tools{" "}
          <button onClick={() => go("/tools/")}>All tools →</button>
        </h2>
        <Categories go={go} />
      </section>
      {CATEGORY_METAS.map((c, i) => {
        let tools = getToolsByCategory(c.id);
        let top = [
          ...new Set([
            ...quick,
            ...common,
            ...tools.filter((x) => x.featured).map((x) => x.slug),
            ...tools.map((x) => x.slug),
          ]),
        ].filter((s) => tools.some((x) => x.slug === s));
        return (
          <section key={c.id}>
            <small className="nk-index">
              {String(i + 1).padStart(2, "0")} /{" "}
              {t("categories." + c.id + ".name")}
            </small>
            <h2>
              {t("categories." + c.id + ".name")}{" "}
              <button onClick={() => go("/" + c.id + "/")}>
                {tools.length} tools →
              </button>
            </h2>
            <Cards items={top.slice(0, 6)} go={go} />
          </section>
        );
      })}
    </div>
  );
}
