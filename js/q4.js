/**
 * ============================================================================
 * COS30045 Data Visualisation – Group 19 (DataVis_G19)
 * File: js/q4.js
 * Author: Matthew Andrew Sengalang (101212013)
 * Purpose:
 *   Interactive Diverging Butterfly Chart for Research Question 4 (RQ4):
 *   "How did the most commonly hospitalised road user groups vary by age and sex?"
 *
 * Data source (exported from KNIME workflow G19_Q4_age_sex):
 *   - data/processed/q4_age_sex.csv (164 rows; 410,868 non-fatal hospitalisations)
 * ============================================================================
 */
(() => {
  "use strict";

  // 1. Locate the #chart-q4 panel and initialise loading state
  const panel = document.getElementById("chart-q4");
  if (!panel) {
    console.error("Q4 chart panel (#chart-q4) could not be found.");
    return;
  }

  const status = panel.querySelector(".chart-placeholder") || document.createElement("p");
  status.className = "q4-status";
  status.setAttribute("role", "status");
  status.textContent = "Loading Q4 data…";
  if (!status.parentNode) panel.append(status);

  const d3 = window.d3;
  if (!d3) {
    status.textContent = "Q4 needs the D3 library. Check your connection and reload the page.";
    return;
  }

  // 2. Chronological age brackets & colourblind-safe Okabe-Ito palette matching Q1/Q2
  const AGE_ORDER = ["0-7", "8-16", "17-25", "26-39", "40-64", "65-74", "75+"];

  const ROAD_USER_CATEGORIES = [
    "Car driver",
    "Car passenger",
    "Motorcyclist",
    "Pedal cyclist",
    "Pedestrian",
    "Other / Heavy / Unknown"
  ];

  const ROAD_USER_COLORS = d3.scaleOrdinal()
    .domain(ROAD_USER_CATEGORIES)
    .range([
      "#0072B2", // Car driver (Okabe-Ito blue)
      "#56B4E9", // Car passenger (Okabe-Ito sky blue)
      "#E69F00", // Motorcyclist (Okabe-Ito orange)
      "#D55E00", // Pedal cyclist (Okabe-Ito vermilion, matching Q1/Q2)
      "#009E73", // Pedestrian (Okabe-Ito bluish green, matching Q1/Q2)
      "#999999"  // Other / Heavy / Unknown (neutral grey, matching Q1/Q2)
    ]);

  // Collapse BITRE's 12 detailed road-user strings into 6 clean categories
  function mapRoadUserGroup(rawLabel) {
    const label = rawLabel.trim();
    if (label === "Car driver") return "Car driver";
    if (label === "Car passenger") return "Car passenger";
    if (label === "Motorcyclist") return "Motorcyclist";
    if (label === "Pedal cyclist") return "Pedal cyclist";
    if (label === "Pedestrian") return "Pedestrian";
    return "Other / Heavy / Unknown";
  }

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

  // 3. Load and aggregate q4_age_sex.csv into 84 demographic-mode cells
  loadCsv("q4_age_sex.csv")
    .then((rawRows) => {
      const parsed = rawRows.map((d) => ({
        age: d["Age group"].trim(),
        sex: d.Sex.trim(),
        roadUserGroup: mapRoadUserGroup(d["Road user"]),
        cases: Number(d["Sum(Hospitalisations)"]),
        bed_days: Number(d["Sum(non_fatal_days)"])
      }));

      // Compute total cases and bed days per (age, sex) group
      const ageSexTotals = new Map();
      for (const age of AGE_ORDER) {
        for (const sex of ["Male", "Female"]) {
          const subset = parsed.filter((d) => d.age === age && d.sex === sex);
          ageSexTotals.set(`${age}|${sex}`, {
            totalCases: d3.sum(subset, (d) => d.cases),
            totalBedDays: d3.sum(subset, (d) => d.bed_days)
          });
        }
      }

      // Build 84 clean cells: 7 Age groups x 2 Sexes x 6 Road user groups
      const cells = [];
      for (const age of AGE_ORDER) {
        for (const sex of ["Male", "Female"]) {
          const totals = ageSexTotals.get(`${age}|${sex}`);
          for (const ru of ROAD_USER_CATEGORIES) {
            const matching = parsed.filter(
              (d) => d.age === age && d.sex === sex && d.roadUserGroup === ru
            );
            const cases = d3.sum(matching, (d) => d.cases);
            const bed_days = d3.sum(matching, (d) => d.bed_days);
            cells.push({
              age,
              sex,
              roadUserGroup: ru,
              cases,
              bed_days,
              share_pct: totals.totalCases > 0 ? Number(((cases / totals.totalCases) * 100).toFixed(1)) : 0,
              weighted_alos: cases > 0 ? Number((bed_days / cases).toFixed(2)) : 0
            });
          }
        }
      }

      renderButterfly(cells, ageSexTotals);
    })
    .catch((err) => {
      status.textContent = `Unable to load Q4 data: ${err.message}`;
    });

  // 4. Render the interactive diverging butterfly chart
  function renderButterfly(cells, ageSexTotals) {
    let viewMode = "stacked";     // "stacked" | "filtered"
    let selectedRoadUser = "ALL"; // "ALL" or one of ROAD_USER_CATEGORIES
    let currentMetric = "cases";  // "cases" | "share_pct" | "weighted_alos"

    const root = d3.select(panel);
    root.html("");

    root.append("h2")
      .attr("class", "q4-heading")
      .text("Two-wheelers drive working-age male injuries, while car occupants dominate female injuries");

    const takeaway = root.append("p")
      .attr("class", "q4-takeaway")
      .attr("aria-live", "polite");

    // Controls: View mode buttons + Road user & Measure dropdowns
    const controls = root.append("div").attr("class", "q4-controls");
    const modeGroup = controls.append("div")
      .attr("class", "q4-mode-group")
      .attr("role", "group")
      .attr("aria-label", "Select chart layout mode");

    [
      { key: "stacked", label: "Stacked by Road User" },
      { key: "filtered", label: "Compare Single Group" }
    ].forEach((btn) => {
      modeGroup.append("button")
        .attr("type", "button")
        .attr("class", "q4-mode-button")
        .attr("data-mode", btn.key)
        .text(btn.label)
        .on("click", () => {
          viewMode = btn.key;
          if (viewMode === "stacked" && currentMetric === "weighted_alos") {
            currentMetric = "cases";
          }
          render();
        });
    });

    const filterGroup = controls.append("div").attr("class", "q4-filter-group");

    // Road-user filter dropdown
    const ruWrap = filterGroup.append("label").attr("class", "q4-select-wrap");
    ruWrap.append("span").text("Road user:");
    const ruSelect = ruWrap.append("select")
      .attr("aria-label", "Filter by road user group")
      .on("change", function () {
        selectedRoadUser = this.value;
        viewMode = "filtered";
        render();
      });

    ruSelect.selectAll("option")
      .data([{ value: "ALL", label: "All Road Users Combined" }, ...ROAD_USER_CATEGORIES.map((r) => ({ value: r, label: r }))])
      .join("option")
      .attr("value", (d) => d.value)
      .text((d) => d.label);

    // Measure dropdown
    const metricWrap = filterGroup.append("label").attr("class", "q4-select-wrap");
    metricWrap.append("span").text("Measure:");
    const metricSelect = metricWrap.append("select")
      .attr("aria-label", "Select measure")
      .on("change", function () {
        currentMetric = this.value;
        if (currentMetric === "weighted_alos") {
          viewMode = "filtered";
        }
        render();
      });

    metricSelect.selectAll("option")
      .data([
        { value: "cases", label: "Hospitalisations (Count)" },
        { value: "share_pct", label: "Within-Sex Share (%)" },
        { value: "weighted_alos", label: "Weighted ALOS (Days)" }
      ])
      .join("option")
      .attr("value", (d) => d.value)
      .text((d) => d.label);

    // Interactive colour legend for the 6 road-user categories
    const legend = root.append("div").attr("class", "q4-legend");
    ROAD_USER_CATEGORIES.forEach((ru) => {
      const btn = legend.append("button")
        .attr("type", "button")
        .attr("class", "q4-legend-item")
        .on("click", () => {
          selectedRoadUser = ru;
          viewMode = "filtered";
          render();
        });

      btn.append("span")
        .attr("class", "q4-legend-swatch")
        .style("background", ROAD_USER_COLORS(ru));

      btn.append("span").text(ru);
    });

    // Responsive SVG container
    const chartWrap = root.append("div").attr("class", "q4-chart");
    const margin = { top: 34, right: 28, bottom: 40, left: 28 };
    const totalW = 880;
    const totalH = 390;
    const centerGap = 72;
    const halfW = (totalW - margin.left - margin.right - centerGap) / 2;
    const innerH = totalH - margin.top - margin.bottom;

    const svg = chartWrap.append("svg")
      .attr("viewBox", `0 0 ${totalW} ${totalH}`)
      .attr("role", "img")
      .attr("aria-label", "Diverging butterfly chart comparing Male and Female road crash hospitalisations by age group")
      .append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    const tooltip = d3.select("body").append("div")
      .attr("class", "q4-tooltip")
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

    function render() {
      modeGroup.selectAll("button")
        .attr("aria-pressed", function () {
          return String(d3.select(this).attr("data-mode") === viewMode);
        });

      ruSelect.property("value", selectedRoadUser);
      metricSelect.property("value", currentMetric);
      legend.style("opacity", viewMode === "stacked" ? 1 : 0.78);

      svg.selectAll("*").remove();

      const y = d3.scaleBand().domain(AGE_ORDER).range([0, innerH]).padding(0.24);

      // Male (left) & Female (right) column headers
      svg.append("text")
        .attr("x", halfW / 2).attr("y", -14)
        .attr("text-anchor", "middle")
        .style("font-weight", "750").style("font-size", "12.5px")
        .attr("fill", "#0072B2")
        .text("← MALE");

      svg.append("text")
        .attr("x", halfW + centerGap + halfW / 2).attr("y", -14)
        .attr("text-anchor", "middle")
        .style("font-weight", "750").style("font-size", "12.5px")
        .attr("fill", "#b91920")
        .text("FEMALE →");

      svg.append("text")
        .attr("x", halfW + centerGap / 2).attr("y", -14)
        .attr("text-anchor", "middle")
        .style("font-weight", "650").style("font-size", "11.5px")
        .attr("fill", "#43433f")
        .text("Age");

      // Central age-group axis labels
      svg.selectAll("text.q4-age-lbl")
        .data(AGE_ORDER)
        .join("text")
        .attr("class", "q4-age-lbl")
        .attr("x", halfW + centerGap / 2)
        .attr("y", (d) => y(d) + y.bandwidth() / 2 + 4)
        .attr("text-anchor", "middle")
        .style("font-weight", "700").style("font-size", "12px")
        .attr("fill", "#151515")
        .text((d) => d);

      if (viewMode === "stacked") {
        const key = currentMetric === "share_pct" ? "share_pct" : "cases";
        const maxExtent = key === "share_pct"
          ? 100
          : d3.max(AGE_ORDER, (age) =>
              Math.max(
                d3.sum(cells.filter((c) => c.age === age && c.sex === "Male"), (c) => c.cases),
                d3.sum(cells.filter((c) => c.age === age && c.sex === "Female"), (c) => c.cases)
              )
            ) * 1.08;

        const xMale = d3.scaleLinear().domain([0, maxExtent]).nice().range([halfW, 0]);
        const xFemale = d3.scaleLinear().domain([0, maxExtent]).nice().range([halfW + centerGap, halfW * 2 + centerGap]);

        svg.append("g")
          .attr("transform", `translate(0,${innerH})`)
          .call(d3.axisBottom(xMale).ticks(5).tickFormat((d) => (key === "share_pct" ? `${d}%` : d3.format("~s")(d))))
          .style("font-size", "11px");

        svg.append("g")
          .attr("transform", `translate(0,${innerH})`)
          .call(d3.axisBottom(xFemale).ticks(5).tickFormat((d) => (key === "share_pct" ? `${d}%` : d3.format("~s")(d))))
          .style("font-size", "11px");

        function drawStacked(sex, xScale, isLeft) {
          for (const age of AGE_ORDER) {
            let cum = 0;
            for (const ru of ROAD_USER_CATEGORIES) {
              const cell = cells.find((c) => c.age === age && c.sex === sex && c.roadUserGroup === ru);
              const start = cum;
              const end = cum + cell[key];
              cum = end;

              svg.append("rect")
                .attr("tabindex", 0)
                .attr("role", "img")
                .attr("aria-label", `Age ${age}, ${sex}, ${ru}: ${cell.cases.toLocaleString()} hospitalisations (${cell.share_pct}%), weighted ALOS ${cell.weighted_alos.toFixed(2)} days`)
                .attr("x", isLeft ? xScale(end) : xScale(start))
                .attr("y", y(age))
                .attr("width", Math.max(0, Math.abs(xScale(end) - xScale(start))))
                .attr("height", y.bandwidth())
                .attr("fill", ROAD_USER_COLORS(ru))
                .attr("stroke", "#ffffff")
                .attr("stroke-width", 0.8)
                .style("cursor", "pointer")
                .on("mousemove", (event) => {
                  showTooltip(event, `
                    <strong>Age ${age} – ${sex} (${ru})</strong><br>
                    Hospitalisations: <strong>${cell.cases.toLocaleString()}</strong> (${cell.share_pct}% of ${sex} group)<br>
                    Non-fatal bed days: <strong>${cell.bed_days.toLocaleString()}</strong><br>
                    Weighted ALOS: <strong>${cell.weighted_alos.toFixed(2)} days</strong>
                  `);
                })
                .on("focus", function () {
                  const rect = this.getBoundingClientRect();
                  showTooltip({ pageX: rect.left + window.scrollX, pageY: rect.top + window.scrollY }, `
                    <strong>Age ${age} – ${sex} (${ru})</strong><br>
                    Hospitalisations: <strong>${cell.cases.toLocaleString()}</strong> (${cell.share_pct}% of ${sex} group)<br>
                    Non-fatal bed days: <strong>${cell.bed_days.toLocaleString()}</strong><br>
                    Weighted ALOS: <strong>${cell.weighted_alos.toFixed(2)} days</strong>
                  `);
                })
                .on("blur", hideTooltip)
                .on("mouseleave", hideTooltip);
            }
          }
        }

        drawStacked("Male", xMale, true);
        drawStacked("Female", xFemale, false);

        takeaway.text(
          key === "cases"
            ? "Working-age males (17–64) record roughly double the hospitalisations of females, driven by motorcyclists and cyclists—whereas at age 75+, female admissions (12,634) slightly exceed male admissions (12,571)."
            : "Within each life stage, car occupants represent roughly half of all female adult injuries, while motorcycles and pedal cycles dominate male injuries from age 8 to 64."
        );
      } else {
        const rows = [];
        for (const age of AGE_ORDER) {
          for (const sex of ["Male", "Female"]) {
            const sub = selectedRoadUser === "ALL"
              ? cells.filter((c) => c.age === age && c.sex === sex)
              : cells.filter((c) => c.age === age && c.sex === sex && c.roadUserGroup === selectedRoadUser);

            const cases = d3.sum(sub, (d) => d.cases);
            const bed_days = d3.sum(sub, (d) => d.bed_days);
            const groupTotal = ageSexTotals.get(`${age}|${sex}`).totalCases;
            rows.push({
              age,
              sex,
              cases,
              bed_days,
              share_pct: groupTotal > 0 ? Number(((cases / groupTotal) * 100).toFixed(1)) : 0,
              weighted_alos: cases > 0 ? Number((bed_days / cases).toFixed(2)) : 0
            });
          }
        }

        const maxVal = d3.max(rows, (d) => d[currentMetric]) * 1.15;
        const xMale = d3.scaleLinear().domain([0, maxVal]).nice().range([halfW, 0]);
        const xFemale = d3.scaleLinear().domain([0, maxVal]).nice().range([halfW + centerGap, halfW * 2 + centerGap]);

        svg.append("g")
          .attr("transform", `translate(0,${innerH})`)
          .call(d3.axisBottom(xMale).ticks(5))
          .style("font-size", "11px");

        svg.append("g")
          .attr("transform", `translate(0,${innerH})`)
          .call(d3.axisBottom(xFemale).ticks(5))
          .style("font-size", "11px");

        const fillOverride = selectedRoadUser === "ALL" ? null : ROAD_USER_COLORS(selectedRoadUser);

        svg.selectAll("rect.q4-bar")
          .data(rows)
          .join("rect")
          .attr("class", "q4-bar")
          .attr("tabindex", 0)
          .attr("role", "img")
          .attr("aria-label", (d) => {
            const label = selectedRoadUser === "ALL" ? "All Road Users" : selectedRoadUser;
            return `Age ${d.age}, ${d.sex}, ${label}: ${d.cases.toLocaleString()} hospitalisations (${d.share_pct}%), weighted ALOS ${d.weighted_alos.toFixed(2)} days`;
          })
          .attr("x", (d) => (d.sex === "Male" ? xMale(d[currentMetric]) : xFemale(0)))
          .attr("y", (d) => y(d.age))
          .attr("width", (d) => (d.sex === "Male"
            ? Math.max(0, halfW - xMale(d[currentMetric]))
            : Math.max(0, xFemale(d[currentMetric]) - xFemale(0))))
          .attr("height", y.bandwidth())
          .attr("fill", (d) => fillOverride || (d.sex === "Male" ? "#0072B2" : "#b91920"))
          .style("cursor", "pointer")
          .on("mousemove", (event, d) => {
            const label = selectedRoadUser === "ALL" ? "All Road Users" : selectedRoadUser;
            showTooltip(event, `
              <strong>Age ${d.age} – ${d.sex} (${label})</strong><br>
              Hospitalisations: <strong>${d.cases.toLocaleString()}</strong> (${d.share_pct}% of age-sex group)<br>
              Non-fatal bed days: <strong>${d.bed_days.toLocaleString()}</strong><br>
              Weighted ALOS: <strong>${d.weighted_alos.toFixed(2)} days</strong>
            `);
          })
          .on("focus", function (_, d) {
            const label = selectedRoadUser === "ALL" ? "All Road Users" : selectedRoadUser;
            const rect = this.getBoundingClientRect();
            showTooltip({ pageX: rect.left + window.scrollX, pageY: rect.top + window.scrollY }, `
              <strong>Age ${d.age} – ${d.sex} (${label})</strong><br>
              Hospitalisations: <strong>${d.cases.toLocaleString()}</strong> (${d.share_pct}% of age-sex group)<br>
              Non-fatal bed days: <strong>${d.bed_days.toLocaleString()}</strong><br>
              Weighted ALOS: <strong>${d.weighted_alos.toFixed(2)} days</strong>
            `);
          })
          .on("blur", hideTooltip)
          .on("mouseleave", hideTooltip);

        svg.selectAll("text.q4-val")
          .data(rows)
          .join("text")
          .attr("class", "q4-val")
          .attr("x", (d) => (d.sex === "Male" ? xMale(d[currentMetric]) - 5 : xFemale(d[currentMetric]) + 5))
          .attr("y", (d) => y(d.age) + y.bandwidth() / 2 + 4)
          .attr("text-anchor", (d) => (d.sex === "Male" ? "end" : "start"))
          .style("font-size", "10.5px")
          .style("font-weight", "650")
          .attr("fill", "#151515")
          .text((d) => {
            if (currentMetric === "cases") return d.cases.toLocaleString();
            if (currentMetric === "share_pct") return `${d.share_pct}%`;
            return `${d.weighted_alos.toFixed(1)}d`;
          });

        const ruLabel = selectedRoadUser === "ALL" ? "all road users combined" : selectedRoadUser.toLowerCase();
        takeaway.text(
          currentMetric === "weighted_alos"
            ? `Average hospital stay for ${ruLabel} rises steeply with age—peaking at nearly 10 days among adults aged 75+ due to greater physical frailty.`
            : `Comparing ${ruLabel} across life stages highlights stark gender divergence in working-age cohorts versus convergence in older age brackets.`
        );
      }
    }

    root.append("p")
      .attr("class", "q4-data-note")
      .text("Covers 410,868 non-fatal traffic hospitalisations with known age group and sex (excluding Missing age and unknown sex). Travel exposure (kilometres travelled or licensing rates) is not recorded, so counts reflect admissions rather than per-trip crash risk. Source: BITRE (2023).");

    render();
  }
})();
