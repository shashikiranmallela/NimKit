import { useRef, useState, useEffect } from "react";
import { usePreferences } from "../state/preferences";
export default function Classic({ tool, initialFile, onClearInitialFile }) {
  const ref = useRef<HTMLIFrameElement>(null),
    [ready, set] = useState(false),
    { resolvedTheme } = usePreferences();
  const slug = tool.original || tool.slug;
  useEffect(() => {
    if (!ready) return;
    const w = ref.current?.contentWindow;
    if (!w) return;
    w.postMessage(
      { type: "classic", file: initialFile, theme: resolvedTheme },
      location.origin,
    );
    if (initialFile) onClearInitialFile?.();
  }, [ready, initialFile, resolvedTheme]);
  return (
    <iframe
      title={tool.slug}
      ref={ref}
      onLoad={() => set(true)}
      className="w-full border-0"
      style={{ height: "80vh", minHeight: 590 }}
      src={"/classic/?embed=1#" + slug}
    />
  );
}
