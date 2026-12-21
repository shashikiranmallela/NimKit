export function PrivacyPage({ onNavigate }) {
  return (
    <section className="nk-page">
      <h1>Privacy</h1>
      <h2>Files and processing</h2>
      <p>
        File transformations run in this tab. NimKit has no document upload
        service. Your browser contacts the host to load the site. Network tools
        such as the HTTP client send requests to the address you choose. Only
        use test credentials.
      </p>
      <h2>On this device</h2>
      <p>
        Preferences, favorites, recent tool names, file names, sizes and small
        previews may be visible to other people using this browser. Keeping full
        recent files is optional. Some editors save local projects. Clear local
        data before leaving a shared computer.
      </p>
      <button className="nk-button" onClick={() => onNavigate("/settings/")}>
        Review local storage
      </button>
    </section>
  );
}
