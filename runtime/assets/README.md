# Bundled browser assets

These files let the DSH Client render a diagram without loading a script from
`viewer.diagrams.net` or a CDN. The Host serves them from `/drawio/assets/*`;
the Client loads them same-origin.

| File | Source | Version | License |
| --- | --- | --- | --- |
| `viewer-static.min.js` | https://viewer.diagrams.net/js/viewer-static.min.js | 32.8.8 | Apache-2.0 |
| `mermaid.min.js` | https://cdn.jsdelivr.net/npm/mermaid@11.17.2/dist/mermaid.min.js | 11.17.2 | MIT |

`manifest.json` records the source, version, and SHA-256 of each file.
`LICENSE-DRAWIO.txt` and `LICENSE-MERMAID.txt` reproduce the upstream license
texts. The minified files keep the upstream license comments embedded in them;
those notices cover the third-party libraries bundled by each upstream build
(for example DOMPurify, pako, lodash and cytoscape).

To refresh an asset, replace the file, update its version and SHA-256 in
`manifest.json`, keep its license text beside it, and run
`node scripts/validate.mjs .`.
