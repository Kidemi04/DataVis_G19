/**
 * ============================================================================
 * COS30045 Data Visualisation – Group 19 (DataVis_G19)
 * File: js/q3.js
 * Author: Matthew Andrew Sengalang (101212013)
 * Purpose:
 *   Interactive Australian States & Territories Choropleth Map linked to a
 *   2011–2021 trend line chart for Research Question 3 (RQ3):
 *   "How did hospitalisation trends and average hospital stays differ across
 *    Australian states and territories?"
 *
 * Data sources (exported from KNIME workflow G19_Q3_state):
 *   - data/processed/q3_summary.csv (8 jurisdictions, 11-year aggregates)
 *   - data/processed/q3_yearly.csv  (88 state-year observations, 2011–2021)
 * ============================================================================
 */
(() => {
  "use strict";

  // 1. Locate the #chart-q3 panel and initialise loading state
  const panel = document.getElementById("chart-q3");
  if (!panel) {
    console.error("Q3 chart panel (#chart-q3) could not be found.");
    return;
  }

  const status = panel.querySelector(".chart-placeholder") || document.createElement("p");
  status.className = "q3-status";
  status.setAttribute("role", "status");
  status.textContent = "Loading Q3 data…";
  if (!status.parentNode) panel.append(status);

  const d3 = window.d3;
  if (!d3) {
    status.textContent = "Q3 needs the D3 library. Check your connection and reload the page.";
    return;
  }

  // 2. Lookup tables for full state names, map label coordinates, and policy breaks
  const STATE_NAMES = {
    NSW: "New South Wales",
    Vic: "Victoria",
    Qld: "Queensland",
    SA: "South Australia",
    WA: "Western Australia",
    Tas: "Tasmania",
    NT: "Northern Territory",
    ACT: "Australian Capital Territory"
  };

  // Geographic [lon, lat] label anchor points for clean non-overlapping text
  const STATE_LABEL_COORDS = {
    WA: [121.5, -25.5],
    NT: [133.5, -19.5],
    SA: [135.5, -30.0],
    Qld: [144.5, -23.0],
    NSW: [146.5, -32.2],
    ACT: [152.0, -35.8], // Offset slightly east with callout line for legibility
    Vic: [144.2, -37.0],
    Tas: [146.6, -42.0]
  };

  // Documented BITRE emergency department (ED) admission policy breaks
  const POLICY_BREAKS = {
    Vic: {
      year: 2012,
      shortLabel: "Vic ED break (Jul 2012)",
      detail: "From 1 July 2012, Victoria excluded cases treated solely in emergency departments."
    },
    NSW: {
      year: 2017,
      shortLabel: "NSW ED break (Jun 2017)",
      detail: "From June 2017, NSW excluded episodes treated solely within an emergency department."
    }
  };

  // Metric configurations for the choropleth map toggle
  const METRIC_CONFIG = {
    cases: {
      key: "cases",
      label: "11-Yr Hospitalisations",
      legendTitle: "11-Year Hospitalisations (2011–2021)",
      format: (d) => d3.format(",d")(Math.round(d)),
      interpolator: d3.interpolateBlues
    },
    weighted_alos: {
      key: "weighted_alos",
      label: "Weighted ALOS (Days)",
      legendTitle: "Weighted Average Stay (Days)",
      format: (d) => `${d.toFixed(2)} d`,
      interpolator: d3.interpolateOranges
    },
    pct_change: {
      key: "pct_change",
      label: "2011–2021 Change (%)",
      legendTitle: "2011–2021 Admission Change (%)",
      format: (d) => `${d > 0 ? "+" : ""}${d.toFixed(1)}%`,
      interpolator: d3.interpolateRdYlBu
    }
  };

  // Self-contained GeoJSON boundaries for Australia's 8 states & territories
  // All exterior rings wound clockwise for d3-geo spherical projection
  const AUSTRALIA_GEOJSON = {
    type: "FeatureCollection",
    features: [
      { type: "Feature", properties: { state: "WA" }, geometry: { type: "Polygon", coordinates: [[[129.0, -14.8], [129.0, -31.7], [124.0, -33.9], [118.0, -35.0], [115.0, -34.3], [114.1, -21.8], [122.2, -18.0], [126.5, -14.0], [129.0, -14.8]]] } },
      { type: "Feature", properties: { state: "NT" }, geometry: { type: "Polygon", coordinates: [[[129.0, -14.8], [130.8, -12.0], [136.8, -12.3], [135.8, -15.0], [138.0, -16.5], [138.0, -26.0], [129.0, -26.0], [129.0, -14.8]]] } },
      { type: "Feature", properties: { state: "SA" }, geometry: { type: "Polygon", coordinates: [[[129.0, -26.0], [138.0, -26.0], [141.0, -26.0], [141.0, -38.0], [138.5, -35.6], [135.8, -34.9], [133.5, -32.2], [129.0, -31.7], [129.0, -26.0]]] } },
      { type: "Feature", properties: { state: "Qld" }, geometry: { type: "Polygon", coordinates: [[[138.0, -16.5], [141.0, -16.8], [142.5, -10.7], [145.4, -15.5], [149.2, -21.1], [153.5, -28.2], [149.0, -29.0], [141.0, -29.0], [141.0, -26.0], [138.0, -26.0], [138.0, -16.5]]] } },
      { type: "Feature", properties: { state: "NSW" }, geometry: { type: "Polygon", coordinates: [[[141.0, -29.0], [149.0, -29.0], [153.5, -28.2], [151.3, -33.9], [150.0, -37.5], [146.5, -36.1], [141.0, -34.0], [141.0, -29.0]]] } },
      { type: "Feature", properties: { state: "ACT" }, geometry: { type: "Polygon", coordinates: [[[148.8, -35.1], [149.4, -35.1], [149.4, -35.9], [148.8, -35.9], [148.8, -35.1]]] } },
      { type: "Feature", properties: { state: "Vic" }, geometry: { type: "Polygon", coordinates: [[[141.0, -34.0], [146.5, -36.1], [150.0, -37.5], [146.4, -39.0], [143.5, -38.8], [141.0, -38.0], [141.0, -34.0]]] } },
      { type: "Feature", properties: { state: "Tas" }, geometry: { type: "Polygon", coordinates: [[[144.6, -40.7], [148.3, -40.9], [147.9, -43.3], [145.3, -43.5], [144.6, -40.7]]] } }
    ]
  };

  // Helper to load CSVs from data/processed/ (primary repo path) with root fallback
  async function loadCsv(filename) {
    for (const path of [`data/processed/${filename}`, filename]) {
      try {
        return await d3.csv(path);
      } catch (_) {
        // Try next candidate path
      }
    }
    throw new Error(`Could not load ${filename}.`);
  }

  // 3. Load, validate, and structure the KNIME CSV datasets
  Promise.all([loadCsv("q3_summary.csv"), loadCsv("q3_yearly.csv")])
    .then(([rawSummary, rawYearly]) => {
      // Remove leading Row 0 title artifact from KNIME Excel Reader
      const yearlyData = rawYearly
        .filter((d) => d["state or territory"] && d["state or territory"].trim() !== "")
        .map((d) => ({
          state: d["state or territory"].trim(),
          year: Number(d["calendar year"]),
          cases: Number(d.cases),
          bed_days: Number(d.bed_days),
          weighted_alos: Number(d.weighted_alos)
        }));

      // Map KNIME's auto-generated GroupBy headers to clean properties
      const summaryData = rawSummary
        .filter((d) => d["state or territory"] && d["state or territory"].trim() !== "")
        .map((d) => {
          const state = d["state or territory"].trim();
          const stateSeries = yearlyData.filter((r) => r.state === state);
          const cases2011 = stateSeries.find((r) => r.year === 2011)?.cases || 0;
          const cases2021 = stateSeries.find((r) => r.year === 2021)?.cases || 0;
          const pctChange = cases2011 > 0
            ? Number((((cases2021 - cases2011) / cases2011) * 100).toFixed(1))
            : 0;

          return {
            state,
            stateName: STATE_NAMES[state] || state,
            cases: Number(d["Sum(Sum(count of cases excluding died in hospitals within 30 days))"]),
            bed_days: Number(d["Sum(Sum(bed days excluding died in hospitals within 30 days))"]),
            weighted_alos: Number(d.weighted_alos),
            break_flag: d.break_flag ? d.break_flag.trim() : "",
            cases2011,
            cases2021,
            pct_change: pctChange
          };
        });

      const summaryByState = new Map(summaryData.map((d) => [d.state, d]));
      renderVisualisation(summaryData, yearlyData, summaryByState);
    })
    .catch((err) => {
      status.textContent = `Unable to load Q3 data: ${err.message}`;
    });

  // 4. Build and render the interactive Q3 choropleth + linked trend line chart
  function renderVisualisation(summaryData, yearlyData, summaryByState) {
    let currentMetric = "cases";
    let selectedState = "NSW";
    let lineMetric = "cases";

    const root = d3.select(panel);
    root.html("");

    // Section heading and dynamic data-driven takeaway
    root.append("h2")
      .attr("class", "q3-heading")
      .text("Populous eastern states lead volume, while remote territories record longer hospital stays");

    const takeaway = root.append("p")
      .attr("class", "q3-takeaway")
      .attr("aria-live", "polite");

    // Control bar: metric toggle buttons + jurisdiction selector dropdown
    const controls = root.append("div").attr("class", "q3-controls");

    const modeGroup = controls.append("div")
      .attr("class", "q3-mode-group")
      .attr("role", "group")
      .attr("aria-label", "Select choropleth map measure");

    Object.values(METRIC_CONFIG).forEach((m) => {
      modeGroup.append("button")
        .attr("type", "button")
        .attr("class", "q3-mode-button")
        .attr("data-metric", m.key)
        .text(m.label)
        .on("click", () => {
          currentMetric = m.key;
          update();
        });
    });

    const selectWrap = controls.append("label").attr("class", "q3-select-wrap");
    selectWrap.append("span").text("Jurisdiction:");
    const stateSelect = selectWrap.append("select")
      .attr("aria-label", "Select Australian state or territory")
      .on("change", function () {
        selectedState = this.value;
        update();
      });

    stateSelect.selectAll("option")
      .data(summaryData.slice().sort((a, b) => d3.descending(a.cases, b.cases)))
      .join("option")
      .attr("value", (d) => d.state)
      .text((d) => `${d.stateName} (${d.state})`);

    // Two-panel responsive grid
    const grid = root.append("div").attr("class", "q3-grid");
    const mapBox = grid.append("div").attr("class", "q3-subpanel");
    const lineBox = grid.append("div").attr("class", "q3-subpanel");

    // Floating tooltip styled to match Q1 and Q2
    const tooltip = d3.select("body").append("div")
      .attr("class", "q3-tooltip")
      .attr("role", "tooltip")
      .style("opacity", 0);

    function showTooltip(event, html) {
      tooltip
        .html(html)
        .style("opacity", 1)
        .style("left", `${event.pageX + 12}px`)
        .style("top", `${event.pageY - 28}px`);
    }

    function hideTooltip() {
      tooltip.style("opacity", 0);
    }

    // --- Left Panel: Australian Choropleth Map ---
    const mapHeader = mapBox.append("div").attr("class", "q3-subhead");
    const mapTitle = mapHeader.append("h3");
    mapHeader.append("span").attr("class", "q3-subhint").text("Click a state to inspect trend");

    const mapW = 440;
    const mapH = 350;
    const svgMap = mapBox.append("svg")
      .attr("viewBox", `0 0 ${mapW} ${mapH}`)
      .attr("role", "img")
      .attr("aria-label", "Choropleth map of Australian states and territories");

    const projection = d3.geoMercator().fitExtent(
      [[14, 12], [mapW - 14, mapH - 52]],
      AUSTRALIA_GEOJSON
    );
    const geoPath = d3.geoPath().projection(projection);

    const statesLayer = svgMap.append("g");
    const labelsLayer = svgMap.append("g");
    const legendLayer = svgMap.append("g").attr("transform", `translate(14, ${mapH - 38})`);

    function renderMap() {
      const cfg = METRIC_CONFIG[currentMetric];
      mapTitle.text(cfg.legendTitle);

      const values = summaryData.map((d) => d[currentMetric]);
      const minVal = d3.min(values);
      const maxVal = d3.max(values);

      // Diverging scale around 0 for % change; sequential scale otherwise
      const colorScale = currentMetric === "pct_change"
        ? d3.scaleDiverging()
            .domain([Math.max(Math.abs(minVal), Math.abs(maxVal)), 0, -Math.max(Math.abs(minVal), Math.abs(maxVal))])
            .interpolator(cfg.interpolator)
        : d3.scaleSequential().domain([minVal, maxVal]).interpolator(cfg.interpolator);

      // Render state polygons with click and keyboard navigation
      statesLayer.selectAll("path.q3-state-shape")
        .data(AUSTRALIA_GEOJSON.features, (d) => d.properties.state)
        .join("path")
        .attr("class", "q3-state-shape")
        .attr("d", geoPath)
        .attr("tabindex", 0)
        .attr("role", "button")
        .attr("aria-label", (d) => {
          const r = summaryByState.get(d.properties.state);
          return `${r.stateName}: ${cfg.format(r[currentMetric])}. Press Enter to view trend.`;
        })
        .attr("stroke", (d) => (d.properties.state === selectedState ? "#151515" : "#ffffff"))
        .attr("stroke-width", (d) => (d.properties.state === selectedState ? 2.5 : 1.2))
        .attr("fill", (d) => colorScale(summaryByState.get(d.properties.state)[currentMetric]))
        .on("click", (_, d) => {
          selectedState = d.properties.state;
          update();
        })
        .on("keydown", (event, d) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            selectedState = d.properties.state;
            update();
          }
        })
        .on("mousemove", (event, d) => {
          const r = summaryByState.get(d.properties.state);
          const brk = POLICY_BREAKS[r.state];
          showTooltip(event, `
            <strong>${r.stateName} (${r.state})</strong><br>
            11-Yr Hospitalisations: <strong>${r.cases.toLocaleString()}</strong><br>
            Weighted ALOS: <strong>${r.weighted_alos.toFixed(2)} days</strong><br>
            2011 → 2021 Change: <strong>${r.pct_change > 0 ? "+" : ""}${r.pct_change}%</strong>
            ${brk ? `<br><span style="color:#b91920;">⚠ ${brk.shortLabel}</span>` : ""}
          `);
        })
        .on("mouseleave", hideTooltip);

      // Callout line for ACT so its label never collides with NSW
      const actCenter = projection([149.1, -35.5]);
      const actLabel = projection(STATE_LABEL_COORDS.ACT);
      labelsLayer.selectAll("line.act-line")
        .data([1])
        .join("line")
        .attr("class", "act-line")
        .attr("x1", actCenter[0]).attr("y1", actCenter[1])
        .attr("x2", actLabel[0] - 14).attr("y2", actLabel[1] - 3)
        .attr("stroke", "#43433f")
        .attr("stroke-width", 1);

      // State abbreviation labels with automatic luminance contrast
      labelsLayer.selectAll("text.state-lbl")
        .data(summaryData, (d) => d.state)
        .join("text")
        .attr("class", "state-lbl")
        .attr("x", (d) => projection(STATE_LABEL_COORDS[d.state])[0])
        .attr("y", (d) => projection(STATE_LABEL_COORDS[d.state])[1])
        .attr("text-anchor", "middle")
        .style("pointer-events", "none")
        .style("font-size", "11px")
        .style("font-weight", (d) => (d.state === selectedState ? "800" : "600"))
        .attr("fill", (d) => {
          const c = d3.color(colorScale(d[currentMetric]));
          const lum = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
          return lum < 135 ? "#ffffff" : "#151515";
        })
        .text((d) => d.state);

      // Continuous colour scale legend
      legendLayer.selectAll("*").remove();
      const legW = 200;
      const defs = svgMap.selectAll("defs").data([1]).join("defs");
      const grad = defs.selectAll("#q3-grad").data([1]).join("linearGradient")
        .attr("id", "q3-grad")
        .attr("x1", "0%").attr("x2", "100%");

      grad.selectAll("stop")
        .data(d3.range(0, 1.01, 0.1))
        .join("stop")
        .attr("offset", (d) => `${d * 100}%`)
        .attr("stop-color", (d) => colorScale(minVal + d * (maxVal - minVal)));

      legendLayer.append("rect")
        .attr("width", legW).attr("height", 9)
        .style("fill", "url(#q3-grad)")
        .attr("stroke", "#b6b4ab");

      legendLayer.append("text").attr("x", 0).attr("y", 22)
        .style("font-size", "11px").attr("fill", "#43433f")
        .text(cfg.format(minVal));

      legendLayer.append("text").attr("x", legW).attr("y", 22)
        .attr("text-anchor", "end")
        .style("font-size", "11px").attr("fill", "#43433f")
        .text(cfg.format(maxVal));
    }

    // --- Right Panel: Synchronised 2011–2021 Trend Line Chart ---
    const lineHeader = lineBox.append("div").attr("class", "q3-subhead");
    const lineTitle = lineHeader.append("h3");
    const subToggle = lineHeader.append("div").attr("class", "q3-subtoggle");

    [
      { key: "cases", text: "Cases" },
      { key: "weighted_alos", text: "ALOS" }
    ].forEach((opt) => {
      subToggle.append("button")
        .attr("type", "button")
        .attr("class", "q3-sub-btn")
        .attr("data-sub", opt.key)
        .text(opt.text)
        .on("click", () => {
          lineMetric = opt.key;
          renderLine();
        });
    });

    const margin = { top: 22, right: 18, bottom: 38, left: 56 };
    const totalW = 440;
    const totalH = 315;
    const innerW = totalW - margin.left - margin.right;
    const innerH = totalH - margin.top - margin.bottom;

    const svgLine = lineBox.append("svg")
      .attr("viewBox", `0 0 ${totalW} ${totalH}`)
      .attr("role", "img")
      .attr("aria-label", "Line chart showing yearly trend from 2011 to 2021 for the selected jurisdiction")
      .append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    const breakNote = lineBox.append("p").attr("class", "q3-break-note");

    function renderLine() {
      subToggle.selectAll("button")
        .attr("aria-pressed", function () {
          return String(d3.select(this).attr("data-sub") === lineMetric);
        });

      svgLine.selectAll("*").remove();

      const info = summaryByState.get(selectedState);
      const series = yearlyData
        .filter((d) => d.state === selectedState)
        .sort((a, b) => a.year - b.year);

      lineTitle.text(`${info.stateName} (${selectedState}): 2011–2021`);

      const x = d3.scaleLinear().domain([2011, 2021]).range([0, innerW]);
      // Start y-axis at zero for graphical integrity
      const y = d3.scaleLinear()
        .domain([0, d3.max(series, (d) => d[lineMetric]) * 1.16])
        .nice()
        .range([innerH, 0]);

      // Horizontal gridlines
      svgLine.append("g")
        .call(d3.axisLeft(y).ticks(5).tickSize(-innerW).tickFormat(""))
        .call((g) => g.select(".domain").remove())
        .call((g) => g.selectAll("line").attr("stroke", "#b6b4ab").attr("stroke-opacity", 0.4));

      // Axes
      svgLine.append("g")
        .attr("transform", `translate(0,${innerH})`)
        .call(d3.axisBottom(x).ticks(6).tickFormat(d3.format("d")))
        .style("font-size", "11px");

      svgLine.append("g")
        .call(d3.axisLeft(y).ticks(5))
        .style("font-size", "11px");

      svgLine.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -innerH / 2)
        .attr("y", -43)
        .attr("text-anchor", "middle")
        .style("font-size", "11px")
        .attr("fill", "#43433f")
        .text(lineMetric === "cases" ? "Hospitalisations (non-fatal)" : "Weighted ALOS (days)");

      // Policy break vertical marker for Victoria (2012) and NSW (2017)
      const brk = POLICY_BREAKS[selectedState];
      if (brk) {
        const bx = x(brk.year);
        svgLine.append("line")
          .attr("x1", bx).attr("x2", bx)
          .attr("y1", 0).attr("y2", innerH)
          .attr("stroke", "#b91920")
          .attr("stroke-width", 1.5)
          .attr("stroke-dasharray", "4,4");

        svgLine.append("text")
          .attr("x", bx + (brk.year > 2015 ? -5 : 5))
          .attr("y", 11)
          .attr("text-anchor", brk.year > 2015 ? "end" : "start")
          .attr("fill", "#b91920")
          .style("font-size", "10.5px")
          .style("font-weight", "700")
          .text(brk.shortLabel);

        breakNote.html(`<strong>Series break:</strong> ${brk.detail}`);
      } else {
        breakNote.html(`<strong>Series note:</strong> Comparable series (2011–2021). 11-year weighted ALOS: <strong>${info.weighted_alos.toFixed(2)} days</strong>.`);
      }

      // Trend path & interactive circle markers
      const pathLine = d3.line()
        .x((d) => x(d.year))
        .y((d) => y(d[lineMetric]));

      svgLine.append("path")
        .datum(series)
        .attr("fill", "none")
        .attr("stroke", "#0072B2")
        .attr("stroke-width", 2.5)
        .attr("d", pathLine);

      svgLine.selectAll("circle.q3-pt")
        .data(series)
        .join("circle")
        .attr("class", "q3-pt")
        .attr("tabindex", 0)
        .attr("role", "img")
        .attr("aria-label", (d) => `${info.stateName} ${d.year}: ${d.cases.toLocaleString()} hospitalisations, weighted ALOS ${d.weighted_alos.toFixed(2)} days`)
        .attr("cx", (d) => x(d.year))
        .attr("cy", (d) => y(d[lineMetric]))
        .attr("r", 4.2)
        .attr("fill", "#0072B2")
        .attr("stroke", "#ffffff")
        .attr("stroke-width", 1.4)
        .style("cursor", "pointer")
        .on("mousemove", (event, d) => {
          showTooltip(event, `
            <strong>${info.stateName} – ${d.year}</strong><br>
            Hospitalisations: <strong>${d.cases.toLocaleString()}</strong><br>
            Non-fatal bed days: <strong>${d.bed_days.toLocaleString()}</strong><br>
            Weighted ALOS: <strong>${d.weighted_alos.toFixed(2)} days</strong>
          `);
        })
        .on("focus", function (_, d) {
          const rect = this.getBoundingClientRect();
          showTooltip({ pageX: rect.left + window.scrollX, pageY: rect.top + window.scrollY }, `
            <strong>${info.stateName} – ${d.year}</strong><br>
            Hospitalisations: <strong>${d.cases.toLocaleString()}</strong><br>
            Non-fatal bed days: <strong>${d.bed_days.toLocaleString()}</strong><br>
            Weighted ALOS: <strong>${d.weighted_alos.toFixed(2)} days</strong>
          `);
        })
        .on("blur", hideTooltip)
        .on("mouseleave", hideTooltip);
    }

    // Data note footer inside chart panel
    const totalCasesAll = d3.sum(summaryData, (d) => d.cases);
    root.append("p")
      .attr("class", "q3-data-note")
      .text(`Non-fatal road traffic hospitalisations (${totalCasesAll.toLocaleString()} state-allocated cases, excluding 7,591 unrecorded/offshore cases). Reporting breaks: Victoria July 2012, NSW June 2017, and 2015–16 rehabilitation bed-day coding change. Raw counts reflect population size rather than per-capita risk. Source: BITRE (2023).`);

    function update() {
      modeGroup.selectAll("button")
        .attr("aria-pressed", function () {
          return String(d3.select(this).attr("data-metric") === currentMetric);
        });

      stateSelect.property("value", selectedState);

      const byCases = summaryData.slice().sort((a, b) => d3.descending(a.cases, b.cases));
      const byAlos = summaryData.slice().sort((a, b) => d3.descending(a.weighted_alos, b.weighted_alos));
      const noBreakGrowth = summaryData.filter((d) => !d.break_flag).sort((a, b) => d3.descending(a.pct_change, b.pct_change));
      const nswRow = summaryByState.get("NSW");

      if (currentMetric === "cases" && byCases.length >= 2) {
        const topTwoShare = (((byCases[0].cases + byCases[1].cases) / totalCasesAll) * 100).toFixed(1);
        takeaway.text(`${byCases[0].stateName} (${byCases[0].cases.toLocaleString()}) and ${byCases[1].stateName} (${byCases[1].cases.toLocaleString()}) recorded the highest 11-year totals, together accounting for ${topTwoShare}% of state-allocated admissions.`);
      } else if (currentMetric === "weighted_alos" && byAlos.length >= 3) {
        takeaway.text(`Decentralised jurisdictions carry the longest stays per crash: ${byAlos[0].stateName} leads at ${byAlos[0].weighted_alos.toFixed(2)} days, followed by ${byAlos[1].stateName} (${byAlos[1].weighted_alos.toFixed(2)}) and ${byAlos[2].state} (${byAlos[2].weighted_alos.toFixed(2)}).`);
      } else if (noBreakGrowth.length >= 1 && nswRow) {
        takeaway.text(`Across jurisdictions without reporting breaks, ${noBreakGrowth[0].stateName} grew +${noBreakGrowth[0].pct_change.toFixed(1)}% (2011–2021), while NSW's apparent ${nswRow.pct_change.toFixed(1)}% fall follows its June 2017 ED policy break.`);
      }

      renderMap();
      renderLine();
    }

    update();
  }
})();
