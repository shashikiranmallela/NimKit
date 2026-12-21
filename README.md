# NimKit 4

NimKit is a free browser toolkit with no sponsor panels, affiliate promotions or donation dialogs. Its primary catalogue has 613 entries across 12 categories. This includes shared conversion presets. The /classic/ folder preserves the previous interface, and previous direct tool links still work.

## Run locally

Use Node 24 for rebuilding. To run the included build on Windows, open PowerShell in this folder, run `python -m http.server 8000 --directory dist` and open http://localhost:8000. Stop with Ctrl+C. Use HTTPS for a public deployment. Serve dist at the website root with directory indexes and standard JavaScript module and WebAssembly MIME types.

## Development

Install dependencies with `npm install` followed by `npm --prefix kit ci`. Use `npm run build` at the root. This rebuilds the classic tool bundles, prepares PDF and TeX resources, checks module imports, builds the interface, generates static routes and verifies links. The first rebuild requires network access to npm and packages.siglum.org. Run `npm test` for the static checks. The included dist folder works without running the build.

Main interface files live under kit/src. Edit kit/classic.html and the unminified dist scripts for the classic tools. Change the site origin in kit/scripts/assemble.cjs and build.cjs if moving to another domain.

## Notes

- The implementation adapts the supplied ToolBox source by Vishal Arora under the MIT licence. See kit/LICENSE and dist/credits.txt. This is an independent site.
- Full recent file copies are optional. On shared computers, turn off recent files and clear saved data. Avoid entering real secrets. HTTP tools can make requests to a URL you specify.
- The PDF editor passes an exported copy to separate tools for replacement, form filling, splitting and redaction. Replacing existing text visually flattens the affected page. Keep your originals. Scanned pages have no text layer. Inspect output before sharing. A drawn signature is a visual annotation.
- Language choices cover the interface and catalogue. Some controls and supplemental entries remain in English. Ranking uses this browser's history. The contact link opens the owner's GitHub profile.
- This release has no claim of complete visual or functional equivalence to any other website. Memory-intensive tasks and video codecs depend on the browser and hardware. TeX resources are large and load on demand.

## Regression checks

Run npm test inside kit for the catalogue and output checks. After building, run node scripts/embedded.cjs there for the embedded panels. The optional mount suite uses @napi-rs/canvas 1.2.1 as a test dependency. Install it with npm install --no-save @napi-rs/canvas@1.2.1 in kit and run npx vitest run scripts/mount.test.ts --environment jsdom. The suite simulates object URLs and checks rendering and sample button interactions. Browser downloads and individual results require separate checks.
