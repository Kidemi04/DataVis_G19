# Hospitalised Injuries from Road Crashes in Australia

Group 19 project for COS30045 Data Visualisation at Swinburne University of Technology (Sarawak). This interactive D3 v7 website explores road crash hospitalisations in Australia (2011–2021) using BITRE datasets processed in KNIME.

- **Live Website:** https://datavis-g19.vercel.app/
- **Repository:** https://github.com/Kidemi04/DataVis_G19

## Preview the website locally

From the repository folder, run:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000 in a browser. Keep the server running while viewing the site. D3 v7 loads from jsDelivr.

## Visualisations (Q1–Q5)

The homepage (`index.html`) introduces the study and links to five dedicated question pages:

- **Q1 (`q1.html`, `js/q1.js`)** — Road user trends (2011 vs 2021 slope chart with Count / Share % toggle and keyboard highlighting).
- **Q2 (`q2.html`, `js/q2.js`)** — Injury severity by road user and age group (bubble chart with weighted average length of stay and age-group filter).
- **Q3 (`q3.html`, `js/q3.js`)** — State and territory comparison (interactive Australian choropleth map linked to a 2011–2021 trend line with Victoria 2012 and NSW 2017 policy-break annotations).
- **Q4 (`q4.html`, `js/q4.js`)** — Age and sex profiles (diverging butterfly chart with stacked composition, single-group comparison, and measure toggles).
- **Q5 (`q5.html`, `js/q5.js`)** — First Nations vs non-Indigenous hospitalisations by remoteness (diverging heatmap linked to a trend chart and 2011–2021 comparison table, with full arrow-key navigation).

## Folder structure

- `index.html`, `q1.html`–`q5.html` — website pages
- `css/` — shared (`style.css`) and per-question (`q1.css`–`q5.css`) stylesheets
- `js/` — D3 v7 visualisation scripts (`q1.js`–`q5.js`) and legacy anchor router (`chapter-links.js`)
- `data/raw/` — original BITRE Excel workbooks and Data Dictionary
- `data/processed/` — KNIME-exported CSV files consumed by the website
- `knime/DataVis_G19.knwf` — **final merged KNIME workflow (Q1–Q5, executed with embedded data)**
- `knime/archive/` — earlier individual member KNIME workflows retained for development history
