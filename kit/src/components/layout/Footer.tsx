import { useT } from "../../i18n";

export interface FooterProps {
  onNavigate: (canonicalPath: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const { t } = useT();

  return (
    <footer
      className="flex flex-wrap gap-4 p-6 text-xs font-semibold"
      style={{ borderTop: "var(--border)" }}
    >
      NimKit <button onClick={() => onNavigate("/about/")}>About</button>
      <button onClick={() => onNavigate("/privacy/")}>
        {t("nav.privacy")}
      </button>
      <a href="/credits.txt">Licenses</a>
      <a href="/classic/">Classic tools</a>
    </footer>
  );
}
