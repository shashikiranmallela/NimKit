import { useState, useEffect } from "react";
import { FileText, Trash2 } from "lucide-react";
import { clearRecents } from "../../state/favorites-recents";
const changed = () => window.dispatchEvent(new Event("filesChanged"));
function enabled() {
  return localStorage.getItem("jk_history") !== "off";
}
function copies() {
  return localStorage.getItem("jk_copies") === "on";
}
let epoch = 0;
async function access(f) {
  const db = await new Promise<IDBDatabase>((ok, bad) => {
    const r = indexedDB.open("nimkit-history", 1);
    r.onupgradeneeded = () =>
      r.result.createObjectStore("items", { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => bad(r.error);
  });
  try {
    return await new Promise((ok, bad) => {
      const tx = db.transaction("items", "readwrite"),
        s = tx.objectStore("items");
      let value;
      const r = s.getAll();
      r.onsuccess = () => {
        const rows = r.result.sort((a, b) => b.time - a.time);
        value = f(s, rows);
      };
      tx.oncomplete = () => ok(value);
      tx.onabort = () => bad(tx.error);
    });
  } finally {
    db.close();
  }
}
export async function remember(file: File) {
  try {
    if (!enabled() || !file || file.name.startsWith("pasted.")) return;
    const generation = epoch,
      id = file.name + "-" + file.size;
    const row: any = { id, name: file.name, size: file.size, time: Date.now() };
    if (/^image\/(png|jpeg|webp|gif)$/.test(file.type) && file.size < 12e6) {
      try {
        const image = await createImageBitmap(file, {
            resizeWidth: 80,
            resizeHeight: 80,
          }),
          c = document.createElement("canvas");
        c.width = c.height = 80;
        c.getContext("2d").drawImage(image, 0, 0);
        image.close();
        row.thumb = c.toDataURL("image/jpeg", 0.7);
      } catch {}
    }
    await access((s, rows) => {
      if (generation !== epoch || !enabled()) return;
      if (copies() && file.size <= 25 * 1024 * 1024) row.file = file;
      s.put(row);
      rows
        .filter((x) => x.id !== id)
        .slice(11)
        .forEach((x) => s.delete(x.id));
    });
    changed();
  } catch {}
}
export function FileHistory({ short = false }) {
  const [items, set] = useState<any[]>([]);
  useEffect(() => {
    let live = true;
    function refresh() {
      access((_, rows) => rows)
        .then((rows: any) => {
          if (live) set(rows);
        })
        .catch(() => {});
    }
    refresh();
    window.addEventListener("filesChanged", refresh);
    return () => {
      live = false;
      window.removeEventListener("filesChanged", refresh);
    };
  }, []);
  return (
    <div className="nk-files">
      {items.length ? (
        items.slice(0, short ? 4 : 12).map((x) => (
          <div className="nk-file" key={x.id}>
            <button
              onClick={() => {
                if (x.file)
                  window.dispatchEvent(
                    new CustomEvent("nk-open", { detail: x.file }),
                  );
                else {
                  let el = document.createElement("input");
                  el.type = "file";
                  el.onchange = () => {
                    if (el.files?.length)
                      window.dispatchEvent(
                        new CustomEvent("nk-open", { detail: el.files[0] }),
                      );
                  };
                  el.click();
                }
              }}
            >
              {x.thumb ? (
                <img src={x.thumb} width={38} height={38} alt="" />
              ) : (
                <FileText size={22} />
              )}
              <span>
                {x.name}
                <small>
                  {Math.ceil(x.size / 1024)} KB ·{" "}
                  {x.file ? "Reopen" : "Select file again"}
                </small>
              </span>
            </button>
            <button
              aria-label="Forget file"
              onClick={async () => {
                await access((s) => s.delete(x.id));
                changed();
              }}
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))
      ) : (
        <div className="nk-empty">
          <strong>No recent files</strong>
          <p>
            {enabled()
              ? "Files opened here appear in this browser. Full copies are off unless you enable them in Settings."
              : "File history is off."}
          </p>
        </div>
      )}
    </div>
  );
}
export function FilePreferences() {
  const [on, toggle] = useState(enabled),
    [save, keep] = useState(copies),
    [msg, note] = useState("");
  async function clear() {
    epoch++;
    await access((s) => s.clear());
    changed();
    note("File history cleared.");
  }
  return (
    <div className="space-y-4">
      <h2>Recent files</h2>
      <label className="flex gap-2">
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => {
            toggle(e.target.checked);
            localStorage.setItem("jk_history", e.target.checked ? "on" : "off");
          }}
        />
        Remember names, sizes and small previews
      </label>
      <label className="flex gap-2">
        <input
          type="checkbox"
          checked={save}
          disabled={!on}
          onChange={async (e) => {
            let v = e.target.checked;
            keep(v);
            localStorage.setItem("jk_copies", v ? "on" : "off");
            if (!v) {
              await access((s, rows) =>
                rows.forEach((x) => {
                  delete x.file;
                  s.put(x);
                }),
              );
              changed();
            }
          }}
        />
        Keep copies of the last 12 files in this browser, up to 25 MB each
      </label>
      <button className="nk-button" onClick={clear}>
        Clear recent files
      </button>{" "}
      <button
        className="nk-button"
        onClick={() => {
          clearRecents();
          localStorage.removeItem("jk_hits");
          note("Tool history cleared.");
        }}
      >
        Clear tool history
      </button>
      <p role="status">{msg}</p>
    </div>
  );
}
