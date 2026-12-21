import { useState } from "react";
import { ArrowUpRight, Star, ChevronRight, Search } from "lucide-react";
import { useT } from "../../i18n";
import {
  getAllTools,
  getToolsByCategory,
  CATEGORY_METAS,
  getCategoryMeta,
  getToolBySlug,
} from "../../tools/registry";
import { useFavorites, toggleFavorite } from "../../state/favorites-recents";
import { CategoryIcon } from "../layout/Icons";

export function Categories({ go }) {
  const { t } = useT();
  return (
    <div className="nk-cats">
      {CATEGORY_METAS.map((c) => (
        <button key={c.id} onClick={() => go("/" + c.id + "/")}>
          <i style={{ background: c.accentVar }}>
            <CategoryIcon category={c.id} />
          </i>
          {t("categories." + c.id + ".name")}
          <small>{getToolsByCategory(c.id).length}</small>
        </button>
      ))}
    </div>
  );
}
export function Cards({ items, go, compact = false }) {
  const { toolMeta } = useT(),
    stars = useFavorites();
  return (
    <div className={"nk-cards " + (compact ? "nk-compact" : "")}>
      {items
        .map((x) => (typeof x === "string" ? getToolBySlug(x) : x))
        .filter(Boolean)
        .map((x) => {
          const m = toolMeta(x.slug),
            active = stars.includes(x.slug),
            c = getCategoryMeta(x.category);
          return (
            <article key={x.slug}>
              <button
                className="nk-open"
                onClick={() => go("/tools/" + x.slug + "/")}
              >
                <i style={{ background: c.accentVar }}>
                  <CategoryIcon category={x.category} />
                </i>
                <b>{m.name}</b>
                {!compact && <small>{m.shortDesc}</small>}
              </button>
              <button
                aria-label={
                  active ? "Remove from favorites" : "Add to favorites"
                }
                onClick={() => toggleFavorite(x.slug)}
              >
                <Star size={15} fill={active ? "#ffd85a" : "none"} />
              </button>
            </article>
          );
        })}
    </div>
  );
}
export function Directory({ onNavigate: go }) {
  const { toolMeta, t } = useT(),
    [q, set] = useState(""),
    [filter, select] = useState("");
  const all = getAllTools(),
    tokens = q.toLowerCase().trim().split(/\s+/);
  const tools = (filter ? getToolsByCategory(filter) : all).filter((x) => {
    const m = toolMeta(x.slug);
    let hay = [x.slug, m.name, m.shortDesc, ...x.keywords]
      .join(" ")
      .toLowerCase();
    return tokens.every((k) => hay.includes(k));
  });
  return (
    <div className="nk-page">
      <h1>All {all.length} tools</h1>
      <p>Choose a tool to open it, or expand a row for instructions.</p>
      <div className="nk-toolbar">
        <Search size={18} />
        <input
          placeholder="Search tools or formats"
          aria-label="Search all tools"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
        <select
          aria-label="Category"
          value={filter}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">All categories</option>
          {CATEGORY_METAS.map((c) => (
            <option key={c.id} value={c.id}>
              {t("categories." + c.id + ".name")}
            </option>
          ))}
        </select>
      </div>
      {!tools.length && <p>No tools match this search.</p>}
      {CATEGORY_METAS.filter((c) => !filter || c.id === filter).map((c) => {
        const a = filter ? tools : tools.filter((x) => x.category === c.id);
        return a.length ? (
          <section key={c.id}>
            <h2>
              {t("categories." + c.id + ".name")} <small>{a.length}</small>
            </h2>
            {a.map((x) => {
              let m = toolMeta(x.slug);
              return (
                <div className="nk-dir" key={x.slug}>
                  <details>
                    <summary>{m.name}</summary>
                    <p>{m.shortDesc}</p>
                    <small>
                      {x.accepts?.extensions?.length
                        ? "Choose a local file in one of these formats — " +
                          x.accepts.extensions.join(", ")
                        : "Enter your input or try the available examples."}{" "}
                      Review the result before saving.
                    </small>
                  </details>
                  <button
                    aria-label={"Open " + m.name}
                    onClick={() => go("/tools/" + x.slug + "/")}
                  >
                    Open <ArrowUpRight size={16} />
                  </button>
                </div>
              );
            })}
          </section>
        ) : null;
      })}
    </div>
  );
}
export function Info({ page, onNavigate: go }) {
  return (
    <div className="nk-page">
      {page === "about" ? (
        <>
          <h1>About NimKit</h1>
          <p>
            NimKit brings document, media and developer tools into one browser
            workspace. Drop a file on Home to see compatible tools, or press
            Ctrl K to search. Star the ones you use often.
          </p>
          <h2>How it works</h2>
          <p>
            Processing happens on your device. Larger files require more memory.
            Keep your originals and check exports before sharing. Network
            utilities send requests when you choose to run them.
          </p>
          <button className="nk-button" onClick={() => go("/privacy/")}>
            Privacy and storage
          </button>
        </>
      ) : (
        <>
          <h1>Guides</h1>
          {[
            [
              "Prepare an application photo",
              "Open Batch Photo Size Target, select the pictures and enter the maximum KB allowed by the application. Download and unpack the ZIP. Check pixel dimensions separately if the form has a width or height requirement.",
              "batch-photo-size-target",
            ],
            [
              "Sign a document",
              "Open a PDF, choose Sign and draw your signature or upload an image. Place it on the correct page and download a new copy. A drawn signature is a visual mark.",
              "pdf-sign",
            ],
            [
              "Clean a spreadsheet",
              "Open your CSV in CSV Studio. Check the delimiter and headings, filter unwanted rows and inspect the first and last records before exporting a copy.",
              "csv-studio",
            ],
            [
              "Prepare a screenshot",
              "Open Screenshot Studio. Pick a background and frame, check the preview and export a PNG. Remove private details before sharing.",
              "screenshot-studio",
            ],
          ].map(([name, body, id]) => (
            <article key={id}>
              <h2>{name}</h2>
              <p>{body}</p>
              <button
                className="nk-button"
                onClick={() => go("/tools/" + id + "/")}
              >
                Open tool →
              </button>
            </article>
          ))}
        </>
      )}
    </div>
  );
}
