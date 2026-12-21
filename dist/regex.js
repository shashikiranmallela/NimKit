onmessage = ({ data: { s, p, f, k } }) => {
  try {
    let r = new RegExp(p, f.includes("g") ? f : f + "g");
    postMessage({
      result:
        k === "split"
          ? s.split(r).join("\n")
          : k === "match"
            ? (s.match(r) || []).join("\n")
            : JSON.stringify(
                Array.from(s.matchAll(r), (m) => ({
                  match: m[0],
                  index: m.index,
                  groups: m.slice(1),
                })),
                null,
                2,
              ),
    });
  } catch (e) {
    postMessage({ error: e.message });
  }
};
