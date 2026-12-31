(() => {
  "use strict";

  // ── SVG Icon Snippets ───────────────────────────────────
  const ICON_PLANE = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>`;
  const ICON_TRAIN = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C8 2 4 2.5 4 6v9.5A3.5 3.5 0 0 0 7.5 19L6 20.5v.5h2l2-2h4l2 2h2v-.5L16.5 19a3.5 3.5 0 0 0 3.5-3.5V6c0-3.5-4-4-8-4zM7.5 17a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm9 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM18 11H6V6h12v5z"/></svg>`;

  // ── Safe Escaping ───────────────────────────────────────
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // ── Persistence Helpers ─────────────────────────────────
  const STORAGE_PINNED = "pulsetrack_pinned_v1";
  const STORAGE_THEME = "pulsetrack_theme_v1";

  function loadPinned() {
    try {
      const raw = localStorage.getItem(STORAGE_PINNED);
      return new Set(raw ? JSON.parse(raw) : []);
    } catch {
      return new Set();
    }
  }

  function savePinned() {
    try {
      localStorage.setItem(STORAGE_PINNED, JSON.stringify([...state.pinned]));
    } catch {
      // Ignore quota / privacy mode errors
    }
  }

  // ── State ───────────────────────────────────────────────
  const state = {
    journeys: INITIAL_JOURNEYS.map((j) => structuredClone(j)),
    mode: "all", // all | flight | train
    status: "all", // all | on-time | delayed | boarding | arrived | pinned
    query: "",
    selectedId: INITIAL_JOURNEYS[0].id,
    pinned: loadPinned(),
    simRunning: true,
    simSpeed: 5, // 1 | 5 | 20
    tickCount: 0,
    lastDetailId: null,
  };

  // ── DOM References ──────────────────────────────────────
  const dom = {
    simClock: document.getElementById("simClock"),
    liveDot: document.getElementById("liveDot"),
    liveStatusText: document.getElementById("liveStatusText"),
    toggleSimBtn: document.getElementById("toggleSimBtn"),
    pauseIcon: document.getElementById("pauseIcon"),
    playIcon: document.getElementById("playIcon"),
    speedSelect: document.getElementById("speedSelect"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    moonIcon: document.getElementById("moonIcon"),
    sunIcon: document.getElementById("sunIcon"),
    brandHome: document.getElementById("brandHome"),
    searchForm: document.getElementById("searchForm"),
    searchInput: document.getElementById("searchInput"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    modeTabs: [...document.querySelectorAll(".mode-tab")],
    statusChips: [...document.querySelectorAll(".chip")],
    sampleBtns: [...document.querySelectorAll(".sample-btn")],
    countAll: document.getElementById("countAll"),
    countFlights: document.getElementById("countFlights"),
    countTrains: document.getElementById("countTrains"),
    pinnedBadge: document.getElementById("pinnedBadge"),
    statActive: document.getElementById("statActive"),
    statBreakdown: document.getElementById("statBreakdown"),
    statOnTime: document.getElementById("statOnTime"),
    statOnTimeCount: document.getElementById("statOnTimeCount"),
    statDelayed: document.getElementById("statDelayed"),
    statAvgDelay: document.getElementById("statAvgDelay"),
    statArrived: document.getElementById("statArrived"),
    worldMap: document.getElementById("worldMap"),
    resultsTitle: document.getElementById("resultsTitle"),
    resultsMeta: document.getElementById("resultsMeta"),
    customCreateBanner: document.getElementById("customCreateBanner"),
    customQueryText: document.getElementById("customQueryText"),
    createCustomFlight: document.getElementById("createCustomFlight"),
    createCustomTrain: document.getElementById("createCustomTrain"),
    cardsGrid: document.getElementById("cardsGrid"),
    emptyState: document.getElementById("emptyState"),
    resetFiltersBtn: document.getElementById("resetFiltersBtn"),
    detailPanel: document.getElementById("detailPanel"),
    detailPlaceholder: document.getElementById("detailPlaceholder"),
    detailContent: document.getElementById("detailContent"),
    toastContainer: document.getElementById("toastContainer"),
  };

  // ── Formatting Helpers ──────────────────────────────────
  function nowTimeStr() {
    const d = new Date();
    return d.toTimeString().slice(0, 5);
  }

  function fullClockStr() {
    return new Date().toTimeString().slice(0, 8);
  }

  function statusLabel(status) {
    switch (status) {
      case "on-time":
        return "On Time";
      case "delayed":
        return "Delayed";
      case "boarding":
        return "Boarding";
      case "arrived":
        return "Arrived";
      default:
        return status;
    }
  }

  function formatDuration(mins) {
    const m = Math.max(0, Math.round(mins));
    const h = Math.floor(m / 60);
    const rem = m % 60;
    if (h === 0) return `${rem}m`;
    return `${h}h ${String(rem).padStart(2, "0")}m`;
  }

  function addMinutesToHHMM(hhmm, offset) {
    const parts = String(hhmm).split(":").map(Number);
    if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return hhmm;
    let total = parts[0] * 60 + parts[1] + Math.round(offset);
    total = ((total % 1440) + 1440) % 1440;
    const h = Math.floor(total / 60);
    const m = total % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  function getEtaText(j) {
    if (j.status === "arrived") return "Arrived";
    const minsLeft = (1 - j.progress) * j.durationMinutes + (j.delayMinutes || 0);
    return `ETA ${formatDuration(minsLeft)}`;
  }

  function showToast(msg) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    dom.toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(8px)";
      el.style.transition = "opacity 0.25s, transform 0.25s";
      setTimeout(() => el.remove(), 260);
    }, 3200);
  }

  // ── Filtering ───────────────────────────────────────────
  function getFilteredJourneys() {
    const q = state.query.trim().toLowerCase();
    return state.journeys.filter((j) => {
      if (state.mode !== "all" && j.type !== state.mode) return false;
      if (state.status === "pinned" && !state.pinned.has(j.id)) return false;
      if (state.status !== "all" && state.status !== "pinned" && j.status !== state.status) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        j.id,
        j.operator,
        j.serviceName,
        j.status,
        j.origin.code,
        j.origin.city,
        j.origin.name,
        j.destination.code,
        j.destination.city,
        j.destination.name,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  // ── World Map Projection (Equirectangular 1000×440) ────
  function projectCoords([lon, lat]) {
    const x = ((lon + 180) / 360) * 1000;
    const y = ((90 - lat) / 180) * 440;
    return [x, y];
  }

  function getArcPoint(p0, p1, t, curvature = 0.22) {
    const mx = (p0[0] + p1[0]) / 2;
    const my = (p0[1] + p1[1]) / 2;
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const dist = Math.hypot(dx, dy);
    // Curve slightly upward for nice great-circle feel
    const cx = mx;
    const cy = Math.max(12, my - Math.min(90, dist * curvature));
    const x = (1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * cx + t * t * p1[0];
    const y = (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * cy + t * t * p1[1];
    return { x, y, cx, cy };
  }

  function initWorldMapBase() {
    const ns = "http://www.w3.org/2000/svg";
    dom.worldMap.innerHTML = "";

    // Subtle lat/lon grid
    const gridGroup = document.createElementNS(ns, "g");
    for (let x = 100; x < 1000; x += 100) {
      const line = document.createElementNS(ns, "line");
      line.setAttribute("x1", x);
      line.setAttribute("y1", 0);
      line.setAttribute("x2", x);
      line.setAttribute("y2", 440);
      line.setAttribute("stroke", "var(--map-grid)");
      line.setAttribute("stroke-width", "1");
      gridGroup.appendChild(line);
    }
    for (let y = 73; y < 440; y += 73) {
      const line = document.createElementNS(ns, "line");
      line.setAttribute("x1", 0);
      line.setAttribute("y1", y);
      line.setAttribute("x2", 1000);
      line.setAttribute("y2", y);
      line.setAttribute("stroke", "var(--map-grid)");
      line.setAttribute("stroke-width", "1");
      gridGroup.appendChild(line);
    }
    dom.worldMap.appendChild(gridGroup);

    // Continents
    const landGroup = document.createElementNS(ns, "g");
    WORLD_POLYGONS.forEach((poly) => {
      const path = document.createElementNS(ns, "polygon");
      const pts = poly.map((c) => projectCoords(c).map((n) => n.toFixed(1)).join(",")).join(" ");
      path.setAttribute("points", pts);
      path.setAttribute("fill", "var(--map-land)");
      path.setAttribute("stroke", "var(--map-land-stroke)");
      path.setAttribute("stroke-width", "0.9");
      path.setAttribute("stroke-linejoin", "round");
      landGroup.appendChild(path);
    });
    dom.worldMap.appendChild(landGroup);

    // Dynamic overlay layer
    const overlay = document.createElementNS(ns, "g");
    overlay.id = "mapOverlay";
    dom.worldMap.appendChild(overlay);
  }

  function renderMapOverlay(filtered) {
    const overlay = document.getElementById("mapOverlay");
    if (!overlay) return;
    const ns = "http://www.w3.org/2000/svg";
    overlay.innerHTML = "";

    const items = filtered.length > 0 ? filtered : [];

    // Draw routes first so markers sit above lines
    items.forEach((j) => {
      const p0 = projectCoords(j.origin.coords);
      const p1 = projectCoords(j.destination.coords);
      const isSelected = j.id === state.selectedId;
      const curve = j.type === "flight" ? 0.22 : 0.08;
      const { cx, cy } = getArcPoint(p0, p1, 0.5, curve);
      const color =
        j.status === "delayed"
          ? "var(--status-warn)"
          : j.type === "flight"
            ? "var(--flight)"
            : "var(--train)";

      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", `M ${p0[0]} ${p0[1]} Q ${cx} ${cy} ${p1[0]} ${p1[1]}`);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", color);
      path.setAttribute("stroke-width", isSelected ? "2.4" : "1.3");
      path.setAttribute("stroke-opacity", isSelected ? "0.95" : "0.42");
      if (j.type === "flight") {
        path.setAttribute("stroke-dasharray", isSelected ? "5 3" : "3 4");
      }
      overlay.appendChild(path);

      // Tiny endpoints
      [p0, p1].forEach((pt) => {
        const dot = document.createElementNS(ns, "circle");
        dot.setAttribute("cx", pt[0]);
        dot.setAttribute("cy", pt[1]);
        dot.setAttribute("r", isSelected ? "3.2" : "2");
        dot.setAttribute("fill", color);
        dot.setAttribute("opacity", isSelected ? "0.9" : "0.55");
        overlay.appendChild(dot);
      });
    });

    // Draw live vehicle markers
    items.forEach((j) => {
      const p0 = projectCoords(j.origin.coords);
      const p1 = projectCoords(j.destination.coords);
      const isSelected = j.id === state.selectedId;
      const curve = j.type === "flight" ? 0.22 : 0.08;
      const pos = getArcPoint(p0, p1, j.progress, curve);
      const color =
        j.status === "delayed"
          ? "var(--status-warn)"
          : j.type === "flight"
            ? "var(--flight)"
            : "var(--train)";

      const g = document.createElementNS(ns, "g");
      g.setAttribute("class", `map-marker${isSelected ? " selected" : ""}`);
      g.setAttribute("transform", `translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`);
      g.setAttribute("role", "button");
      g.setAttribute("tabindex", "0");
      g.setAttribute("aria-label", `Inspect ${j.id} from ${j.origin.city} to ${j.destination.city}`);

      const halo = document.createElementNS(ns, "circle");
      halo.setAttribute("class", "marker-halo");
      halo.setAttribute("r", isSelected ? "14" : "9");
      halo.setAttribute("fill", color);
      halo.setAttribute("opacity", isSelected ? "0.3" : "0.18");
      g.appendChild(halo);

      const core = document.createElementNS(ns, "circle");
      core.setAttribute("r", isSelected ? "5.6" : "4.2");
      core.setAttribute("fill", color);
      core.setAttribute("stroke", "var(--surface)");
      core.setAttribute("stroke-width", "1.6");
      g.appendChild(core);

      const label = document.createElementNS(ns, "text");
      label.setAttribute("class", "map-label");
      label.setAttribute("x", "8");
      label.setAttribute("y", "-6");
      label.textContent = j.id;
      g.appendChild(label);

      const select = () => selectJourney(j.id, true);
      g.addEventListener("click", select);
      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          select();
        }
      });

      overlay.appendChild(g);
    });
  }

  // ── KPI Stats & Tab Counts ──────────────────────────────
  function renderStats() {
    const all = state.journeys;
    const flights = all.filter((j) => j.type === "flight").length;
    const trains = all.filter((j) => j.type === "train").length;
    const onTime = all.filter((j) => j.status === "on-time" || j.status === "boarding").length;
    const delayedItems = all.filter((j) => j.status === "delayed");
    const arrived = all.filter((j) => j.status === "arrived").length;
    const active = all.length - arrived;
    const avgDelay = delayedItems.length
      ? Math.round(delayedItems.reduce((s, j) => s + (j.delayMinutes || 0), 0) / delayedItems.length)
      : 0;
    const onTimePct = all.length ? Math.round(((all.length - delayedItems.length) / all.length) * 100) : 100;

    dom.countAll.textContent = all.length;
    dom.countFlights.textContent = flights;
    dom.countTrains.textContent = trains;
    dom.pinnedBadge.textContent = state.pinned.size;

    dom.statActive.textContent = active;
    dom.statBreakdown.textContent = `${flights} flights • ${trains} trains`;
    dom.statOnTime.textContent = `${onTimePct}%`;
    dom.statOnTimeCount.textContent = `${onTime} active on schedule`;
    dom.statDelayed.textContent = delayedItems.length;
    dom.statAvgDelay.textContent = delayedItems.length
      ? `Avg delay ${avgDelay} min`
      : "No active delays";
    dom.statArrived.textContent = arrived;
  }

  // ── Cards List ──────────────────────────────────────────
  function renderCards(filtered) {
    const modeLabel =
      state.mode === "flight" ? "Flights" : state.mode === "train" ? "Trains" : "Active Journeys";
    dom.resultsTitle.textContent = modeLabel;
    dom.resultsMeta.textContent = `Showing ${filtered.length} ${filtered.length === 1 ? "result" : "results"}`;

    // Show custom route generator when user typed something >= 2 chars that has no exact ID match
    const q = state.query.trim();
    const hasExactId = state.journeys.some((j) => j.id.toLowerCase() === q.toLowerCase());
    if (q.length >= 2 && !hasExactId && filtered.length === 0) {
      dom.customQueryText.textContent = q.toUpperCase();
      dom.customCreateBanner.classList.remove("hidden");
    } else {
      dom.customCreateBanner.classList.add("hidden");
    }

    if (filtered.length === 0) {
      dom.cardsGrid.innerHTML = "";
      dom.emptyState.classList.toggle("hidden", !dom.customCreateBanner.classList.contains("hidden"));
      return;
    }

    dom.emptyState.classList.add("hidden");

    dom.cardsGrid.innerHTML = filtered
      .map((j) => {
        const isSelected = j.id === state.selectedId;
        const isPinned = state.pinned.has(j.id);
        const pct = Math.round(j.progress * 100);
        const barColorClass = j.status === "delayed" ? "delayed" : j.type;
        const kmLeft = Math.round(j.distanceTotalKm * (1 - j.progress));
        const speedText = j.speedKmh > 0 ? `${j.speedKmh} km/h` : j.status === "arrived" ? "Docked" : "At Gate";
        const delayTag = j.delayMinutes > 0 ? ` (+${j.delayMinutes}m)` : "";

        return `
          <article class="journey-card type-${j.type}${isSelected ? " selected" : ""}" data-id="${escapeHtml(j.id)}" tabindex="0" role="button" aria-pressed="${isSelected}">
            <div class="card-top">
              <div class="card-id-group">
                <div class="type-icon ${j.type}">${j.type === "flight" ? ICON_PLANE : ICON_TRAIN}</div>
                <div>
                  <div class="card-id">${escapeHtml(j.id)}</div>
                  <div class="card-operator">${escapeHtml(j.operator)} • ${escapeHtml(j.serviceName)}</div>
                </div>
              </div>
              <div class="card-top-right">
                <span class="status-badge ${j.status}">${escapeHtml(statusLabel(j.status))}${delayTag}</span>
                <button type="button" class="pin-btn${isPinned ? " pinned" : ""}" data-pin="${escapeHtml(j.id)}" title="${isPinned ? "Unpin tracker" : "Pin tracker"}" aria-label="${isPinned ? "Unpin" : "Pin"} ${escapeHtml(j.id)}">${isPinned ? "★" : "☆"}</button>
              </div>
            </div>

            <div class="card-route">
              <div class="endpoint">
                <span class="endpoint-code">${escapeHtml(j.origin.code)}</span>
                <span class="endpoint-city">${escapeHtml(j.origin.city)}</span>
              </div>
              <div class="progress-track-wrap">
                <div class="progress-bar">
                  <div class="progress-fill ${barColorClass}" style="width:${pct}%"></div>
                  <div class="progress-dot ${barColorClass}" style="left:${pct}%"></div>
                </div>
                <div class="progress-meta mono">
                  <span>${pct}%</span>
                  <span>${kmLeft.toLocaleString()} km left</span>
                </div>
              </div>
              <div class="endpoint end">
                <span class="endpoint-code">${escapeHtml(j.destination.code)}</span>
                <span class="endpoint-city">${escapeHtml(j.destination.city)}</span>
              </div>
            </div>

            <div class="card-footer">
              <span><strong>${escapeHtml(getEtaText(j))}</strong></span>
              <span class="mono">${escapeHtml(speedText)}</span>
            </div>
          </article>
        `;
      })
      .join("");

    // Wire events
    dom.cardsGrid.querySelectorAll(".journey-card").forEach((card) => {
      card.addEventListener("click", (e) => {
        const pinBtn = e.target.closest("[data-pin]");
        if (pinBtn) {
          e.stopPropagation();
          togglePin(pinBtn.dataset.pin);
          return;
        }
        selectJourney(card.dataset.id, true);
      });
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          selectJourney(card.dataset.id, true);
        }
      });
    });
  }

  // ── Detail Panel ────────────────────────────────────────
  function buildDetailRouteSvg(j) {
    const color =
      j.status === "delayed"
        ? "var(--status-warn)"
        : j.type === "flight"
          ? "var(--flight)"
          : "var(--train)";
    const t = Math.max(0, Math.min(1, j.progress));

    if (j.type === "flight") {
      // Curved flight arc from (24,62) through control (180,6) to (336,62)
      const x0 = 24, y0 = 62, cx = 180, cy = 4, x1 = 336, y1 = 62;
      const vx = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1;
      const vy = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1;
      // Tangent angle for plane rotation
      const tx = 2 * (1 - t) * (cx - x0) + 2 * t * (x1 - cx);
      const ty = 2 * (1 - t) * (cy - y0) + 2 * t * (y1 - cy);
      const angle = (Math.atan2(ty, tx) * 180) / Math.PI + 90;

      return `
        <svg viewBox="0 0 360 76" aria-hidden="true">
          <path d="M ${x0} ${y0} Q ${cx} ${cy} ${x1} ${y1}" fill="none" stroke="var(--border-strong)" stroke-width="2" stroke-dasharray="4 4"/>
          <line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="var(--border)" stroke-width="1"/>
          <circle cx="${x0}" cy="${y0}" r="4.5" fill="${color}"/>
          <circle cx="${x1}" cy="${y1}" r="4.5" fill="var(--surface)" stroke="${color}" stroke-width="2"/>
          <g transform="translate(${vx.toFixed(1)}, ${vy.toFixed(1)}) rotate(${angle.toFixed(1)})">
            <circle r="11" fill="${color}" opacity="0.18"/>
            <path d="M0 -8 L2.5 -2 L8 1 L8 3 L2.5 1.5 L2 6 L4 7.5 L4 9 L0 8 L-4 9 L-4 7.5 L-2 6 L-2.5 1.5 L-8 3 L-8 1 L-2.5 -2 Z" fill="${color}"/>
          </g>
        </svg>
      `;
    }

    // Rail track horizontal schematic with stop ticks
    const x0 = 24, x1 = 336, y = 40;
    const vx = x0 + (x1 - x0) * t;
    const stopTicks = j.stops
      .map((s) => {
        const sx = x0 + (x1 - x0) * s.progressAt;
        const passed = t >= s.progressAt;
        return `<circle cx="${sx.toFixed(1)}" cy="${y}" r="4" fill="${passed ? color : "var(--surface)"}" stroke="${passed ? color : "var(--border-strong)"}" stroke-width="2"/>
                <text x="${sx.toFixed(1)}" y="${y + 18}" text-anchor="middle" font-size="9" font-family="JetBrains Mono, monospace" fill="var(--text-muted)">${escapeHtml(s.code)}</text>`;
      })
      .join("");

    return `
      <svg viewBox="0 0 360 76" aria-hidden="true">
        <line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="var(--border-strong)" stroke-width="4" stroke-linecap="round"/>
        <line x1="${x0}" y1="${y}" x2="${vx.toFixed(1)}" y2="${y}" stroke="${color}" stroke-width="4" stroke-linecap="round"/>
        ${stopTicks}
        <g transform="translate(${vx.toFixed(1)}, ${y - 16})">
          <rect x="-11" y="-8" width="22" height="14" rx="4" fill="${color}"/>
          <circle cx="-5" cy="1" r="1.7" fill="#fff"/>
          <circle cx="5" cy="1" r="1.7" fill="#fff"/>
          <rect x="-7" y="-5" width="14" height="3.5" rx="1" fill="#fff" opacity="0.85"/>
        </g>
      </svg>
    `;
  }

  function renderDetail() {
    const j = state.journeys.find((item) => item.id === state.selectedId);
    if (!j) {
      dom.detailPlaceholder.classList.remove("hidden");
      dom.detailContent.classList.add("hidden");
      return;
    }

    dom.detailPlaceholder.classList.add("hidden");
    dom.detailContent.classList.remove("hidden");

    const isPinned = state.pinned.has(j.id);
    const pct = Math.round(j.progress * 100);
    const distDone = Math.round(j.distanceTotalKm * j.progress);
    const distLeft = Math.max(0, j.distanceTotalKm - distDone);
    const estArr = j.delayMinutes > 0 ? addMinutesToHHMM(j.destination.timeSched, j.delayMinutes) : j.destination.timeSched;

    const telemetryItems =
      j.type === "flight"
        ? [
            { label: "Ground Speed", val: j.speedKmh ? `${j.speedKmh} km/h` : "0 km/h" },
            { label: "Altitude", val: j.altitudeFt ? `${j.altitudeFt.toLocaleString()} ft` : "Ground" },
            { label: "Heading", val: `${j.headingDeg}°` },
            { label: "Gate / Term", val: `${j.origin.terminal} • ${j.origin.gate}` },
            { label: "Baggage", val: j.destination.baggage || "TBD" },
            { label: "Dest Weather", val: j.destination.weather },
          ]
        : [
            { label: "Live Speed", val: j.speedKmh ? `${j.speedKmh} km/h` : "Halted" },
            { label: "Distance Left", val: `${distLeft.toLocaleString()} km` },
            { label: "Next Stop", val: j.nextStation || j.destination.city },
            { label: "Origin PF", val: j.origin.platform || "PF 1" },
            { label: "Dest PF", val: j.destination.platform || "PF 2" },
            { label: "Consist", val: j.coaches || "Standard" },
          ];

    // Stops timeline
    let currentAssigned = false;
    const timelineHtml = j.stops
      .map((stop, idx) => {
        const isLast = idx === j.stops.length - 1;
        let cls = "";
        if (j.status === "arrived" || j.progress >= stop.progressAt + 0.02) {
          cls = "passed";
        } else if (!currentAssigned) {
          cls = `current ${j.type}`;
          currentAssigned = true;
        }
        const liveTime = j.delayMinutes > 0 ? addMinutesToHHMM(stop.sched, j.delayMinutes) : stop.sched;
        return `
          <div class="tl-item ${cls}">
            <div class="tl-line">
              <div class="tl-node"></div>
              ${isLast ? "" : '<div class="tl-connector"></div>'}
            </div>
            <div>
              <div class="tl-title">${escapeHtml(stop.label)}</div>
              <div class="tl-detail">${escapeHtml(stop.detail)}</div>
            </div>
            <div class="tl-time">
              <div>${escapeHtml(liveTime)}</div>
              ${j.delayMinutes > 0 ? `<div style="color:var(--status-warn);font-size:0.68rem;">+${j.delayMinutes}m</div>` : ""}
            </div>
          </div>
        `;
      })
      .join("");

    const eventsHtml = j.events
      .slice(0, 6)
      .map(
        (ev) => `
          <div class="event-row">
            <span class="event-time">${escapeHtml(ev.time)}</span>
            <span class="event-text">${escapeHtml(ev.text)}</span>
          </div>
        `
      )
      .join("");

    const prevScroll = dom.detailContent.scrollTop;

    dom.detailContent.innerHTML = `
      <div class="detail-header">
        <div class="detail-header-row">
          <div class="detail-title">
            <div class="type-icon ${j.type}">${j.type === "flight" ? ICON_PLANE : ICON_TRAIN}</div>
            <div>
              <h2>${escapeHtml(j.id)}</h2>
              <div class="detail-subtitle">${escapeHtml(j.operator)} • ${escapeHtml(j.serviceName)}</div>
            </div>
          </div>
          <div class="detail-actions">
            <button type="button" class="detail-action-btn${isPinned ? " pinned" : ""}" id="detailPinBtn">
              ${isPinned ? "★ Pinned" : "☆ Pin"}
            </button>
            <button type="button" class="detail-action-btn" id="detailShareBtn" title="Copy tracking link">
              Share
            </button>
            <button type="button" class="detail-action-btn close-drawer-btn" id="closeDrawerBtn" aria-label="Close details">
              ✕
            </button>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:0.55rem;flex-wrap:wrap;">
          <span class="status-badge ${j.status}">${escapeHtml(statusLabel(j.status))}${j.delayMinutes > 0 ? ` (+${j.delayMinutes}m)` : ""}</span>
          <span class="mono" style="font-size:0.78rem;color:var(--text-secondary);">${escapeHtml(getEtaText(j))}</span>
          <span style="font-size:0.76rem;color:var(--text-muted);">• ${pct}% complete</span>
        </div>
      </div>

      <div class="route-visualizer">
        <div class="route-endpoints">
          <div class="rv-end">
            <span class="rv-code">${escapeHtml(j.origin.code)}</span>
            <span class="rv-city">${escapeHtml(j.origin.city)}</span>
            <span class="rv-airport">${escapeHtml(j.origin.name)}</span>
            <span class="rv-time">DEP ${escapeHtml(j.origin.timeSched)}</span>
          </div>
          <div class="rv-end right">
            <span class="rv-code">${escapeHtml(j.destination.code)}</span>
            <span class="rv-city">${escapeHtml(j.destination.city)}</span>
            <span class="rv-airport">${escapeHtml(j.destination.name)}</span>
            <span class="rv-time">ARR ${escapeHtml(estArr)}${j.delayMinutes > 0 ? `<span class="delayed-text">(${escapeHtml(j.destination.timeSched)})</span>` : ""}</span>
          </div>
        </div>
        <div class="route-svg-wrap">${buildDetailRouteSvg(j)}</div>
        <div class="rv-summary mono">
          <span>${distDone.toLocaleString()} km covered</span>
          <span>Total ${j.distanceTotalKm.toLocaleString()} km</span>
          <span>${distLeft.toLocaleString()} km left</span>
        </div>
      </div>

      <div class="telemetry-grid">
        ${telemetryItems
          .map(
            (t) => `
              <div class="tele-box">
                <div class="tele-label">${escapeHtml(t.label)}</div>
                <div class="tele-val" title="${escapeHtml(t.val)}">${escapeHtml(t.val)}</div>
              </div>
            `
          )
          .join("")}
      </div>

      <div class="detail-sim-bar">
        <span>Test live event:</span>
        <div class="sim-btn-group">
          <button type="button" class="mini-btn" id="simDelayBtn">+15m Delay</button>
          <button type="button" class="mini-btn" id="simClearDelayBtn">Clear Delay</button>
          <button type="button" class="mini-btn" id="simAdvanceBtn">Advance +10%</button>
        </div>
      </div>

      <div class="detail-section">
        <h3>Route Timeline</h3>
        <div class="timeline">${timelineHtml}</div>
      </div>

      <div class="detail-section">
        <h3>Live Telemetry Log</h3>
        <div class="events-list">${eventsHtml}</div>
      </div>
    `;

    // Preserve scroll position on live ticks for the same journey
    if (state.lastDetailId === j.id) {
      dom.detailContent.scrollTop = prevScroll;
    } else {
      dom.detailContent.scrollTop = 0;
      state.lastDetailId = j.id;
    }

    // Wire detail buttons
    document.getElementById("detailPinBtn").addEventListener("click", () => togglePin(j.id));
    document.getElementById("detailShareBtn").addEventListener("click", () => copyShareLink(j.id));
    document.getElementById("closeDrawerBtn").addEventListener("click", () => {
      dom.detailPanel.classList.remove("open-mobile");
    });

    document.getElementById("simDelayBtn").addEventListener("click", () => {
      j.delayMinutes += 15;
      if (j.status !== "arrived") j.status = "delayed";
      addEvent(j, `Operational hold reported: delay updated to +${j.delayMinutes}m.`);
      showToast(`${j.id} delayed by +${j.delayMinutes} min`);
      renderAll();
    });

    document.getElementById("simClearDelayBtn").addEventListener("click", () => {
      j.delayMinutes = 0;
      if (j.status === "delayed") j.status = "on-time";
      addEvent(j, "Delay cleared. Back on scheduled trajectory.");
      showToast(`${j.id} is back on time`);
      renderAll();
    });

    document.getElementById("simAdvanceBtn").addEventListener("click", () => {
      if (j.status === "arrived") {
        j.progress = 0.05;
        j.status = "on-time";
        j.speedKmh = j.cruiseSpeedKmh;
        j.altitudeFt = j.type === "flight" ? 34000 : undefined;
        addEvent(j, "Restarted simulated journey from departure sector.");
      } else {
        j.progress = Math.min(1, j.progress + 0.1);
        if (j.status === "boarding") {
          j.status = "on-time";
          j.speedKmh = j.cruiseSpeedKmh;
        }
        if (j.progress >= 1) {
          completeJourney(j);
        } else {
          updateNextStation(j);
          addEvent(j, `Telemetry fast-forwarded to ${Math.round(j.progress * 100)}% complete.`);
        }
      }
      renderAll();
    });
  }

  // ── Actions ─────────────────────────────────────────────
  function addEvent(j, text) {
    j.events.unshift({ time: nowTimeStr(), text });
    if (j.events.length > 10) j.events.length = 10;
  }

  function updateNextStation(j) {
    if (j.type !== "train") return;
    const next = j.stops.find((s) => s.progressAt > j.progress + 0.02);
    j.nextStation = next ? next.label : j.destination.city;
  }

  function completeJourney(j) {
    j.progress = 1;
    j.status = "arrived";
    j.speedKmh = 0;
    if (j.type === "flight") j.altitudeFt = 0;
    if (j.type === "train") j.nextStation = "Terminated";
    addEvent(j, `Arrived at ${j.destination.name} (${j.destination.code}).`);
    showToast(`${j.id} arrived at ${j.destination.city}`);
  }

  function selectJourney(id, openMobile = false) {
    state.selectedId = id;
    renderAll();
    if (openMobile && window.innerWidth <= 1024) {
      dom.detailPanel.classList.add("open-mobile");
    }
    // Update URL query cleanly without reload
    const url = new URL(window.location.href);
    url.searchParams.set("id", id);
    window.history.replaceState({}, "", url.toString());
  }

  function togglePin(id) {
    if (state.pinned.has(id)) {
      state.pinned.delete(id);
      showToast(`Removed ${id} from pinned`);
    } else {
      state.pinned.add(id);
      showToast(`Pinned ${id} to favorites`);
    }
    savePinned();
    renderAll();
  }

  async function copyShareLink(id) {
    const url = new URL(window.location.href);
    url.searchParams.set("id", id);
    try {
      await navigator.clipboard.writeText(url.toString());
      showToast(`Copied live link for ${id}`);
    } catch {
      showToast(`Share ID: ${id}`);
    }
  }

  // ── Custom Journey Generator (for user-entered unknown IDs) ──
  const CUSTOM_HUBS = [
    { code: "BLR", city: "Bengaluru", name: "Kempegowda Intl / SBC", coords: [77.7, 13.2] },
    { code: "DEL", city: "New Delhi", name: "Indira Gandhi / NDLS", coords: [77.1, 28.56] },
    { code: "BOM", city: "Mumbai", name: "Chhatrapati Shivaji / MMCT", coords: [72.87, 19.09] },
    { code: "MAA", city: "Chennai", name: "Chennai Intl / MAS", coords: [80.17, 12.99] },
    { code: "HYD", city: "Hyderabad", name: "Rajiv Gandhi / SC", coords: [78.43, 17.24] },
    { code: "LHR", city: "London", name: "Heathrow / St Pancras", coords: [-0.45, 51.47] },
    { code: "FRA", city: "Frankfurt", name: "Frankfurt Main", coords: [8.57, 50.03] },
    { code: "SIN", city: "Singapore", name: "Changi Hub", coords: [103.99, 1.36] },
    { code: "DXB", city: "Dubai", name: "Dubai Intl", coords: [55.36, 25.25] },
  ];

  function createCustomJourney(rawId, type) {
    const id = rawId.trim().toUpperCase().slice(0, 14);
    if (!id) return;

    const existing = state.journeys.find((j) => j.id.toUpperCase() === id);
    if (existing) {
      selectJourney(existing.id, true);
      return;
    }

    // Deterministic hash so the same ID gets a consistent route
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
    const orig = CUSTOM_HUBS[hash % (type === "train" ? 5 : CUSTOM_HUBS.length)];
    let dest = CUSTOM_HUBS[(hash + 3) % (type === "train" ? 5 : CUSTOM_HUBS.length)];
    if (dest.code === orig.code) dest = CUSTOM_HUBS[(hash + 1) % 5];

    const distKm = type === "flight" ? 1200 + (hash % 4200) : 340 + (hash % 980);
    const cruise = type === "flight" ? 890 : 126;
    const duration = Math.round((distKm / (type === "flight" ? 820 : 88)) * 60);

    const newItem = {
      id,
      type,
      operator: type === "flight" ? "Simulated Air Carrier" : "Simulated Express Rail",
      serviceName: type === "flight" ? "Airbus A321neo (Sim)" : "Superfast Express (Sim)",
      status: "on-time",
      delayMinutes: 0,
      progress: 0.22,
      speedKmh: cruise,
      cruiseSpeedKmh: cruise,
      altitudeFt: type === "flight" ? 34000 : undefined,
      headingDeg: type === "flight" ? (hash % 360) : undefined,
      coaches: type === "train" ? "18 Coaches • AC" : undefined,
      nextStation: type === "train" ? `${dest.city} Central` : undefined,
      distanceTotalKm: distKm,
      origin: {
        ...orig,
        terminal: type === "flight" ? "T2" : undefined,
        gate: type === "flight" ? `G${(hash % 28) + 1}` : undefined,
        platform: type === "train" ? `PF ${(hash % 8) + 1}` : undefined,
        timeSched: nowTimeStr(),
        weather: "24°C • Clear",
      },
      destination: {
        ...dest,
        terminal: type === "flight" ? "T1" : undefined,
        gate: type === "flight" ? `A${(hash % 18) + 1}` : undefined,
        baggage: type === "flight" ? `Belt ${(hash % 6) + 1}` : undefined,
        platform: type === "train" ? `PF ${(hash % 6) + 1}` : undefined,
        timeSched: addMinutesToHHMM(nowTimeStr(), duration),
        weather: "21°C • Partly Cloudy",
      },
      durationMinutes: duration,
      stops: [
        { code: orig.code, label: `${orig.city} (${orig.code})`, detail: "Departure", sched: nowTimeStr(), progressAt: 0 },
        { code: "MID", label: type === "flight" ? "Cruise Sector" : "Midpoint Junction", detail: type === "flight" ? "FL340 Waypoint" : "3m halt", sched: addMinutesToHHMM(nowTimeStr(), duration * 0.5), progressAt: 0.5 },
        { code: dest.code, label: `${dest.city} (${dest.code})`, detail: "Arrival", sched: addMinutesToHHMM(nowTimeStr(), duration), progressAt: 1 },
      ],
      events: [
        { time: nowTimeStr(), text: `Custom live simulation initialized for ${id}.` },
      ],
    };

    state.journeys.unshift(newItem);
    state.mode = "all";
    state.status = "all";
    state.query = id;
    dom.searchInput.value = id;
    dom.clearSearchBtn.classList.remove("hidden");
    syncFilterButtons();
    selectJourney(id, true);
    showToast(`Started live simulation for ${id}`);
  }

  // ── Simulation Loop ─────────────────────────────────────
  function tickSimulation() {
    dom.simClock.textContent = fullClockStr();
    if (!state.simRunning) return;

    state.tickCount += 1;
    // Speed multiplier scales progress step cleanly so motion is visible and smooth
    const stepBase = 0.0014 * state.simSpeed;

    state.journeys.forEach((j) => {
      if (j.status === "arrived") return;

      if (j.status === "boarding") {
        j.progress += stepBase * 0.35;
        if (j.progress >= 0.08) {
          j.status = "on-time";
          j.speedKmh = Math.round(j.cruiseSpeedKmh * 0.86);
          if (j.type === "flight") j.altitudeFt = 26000;
          addEvent(
            j,
            j.type === "flight"
              ? `Departed ${j.origin.code}; climbing through FL260.`
              : `Departed ${j.origin.name} on schedule.`
          );
          showToast(`${j.id} has departed ${j.origin.code}`);
        }
        return;
      }

      // Advance active flight/train
      const paceFactor = j.type === "train" ? 1.15 : 0.85;
      j.progress = Math.min(1, j.progress + stepBase * paceFactor);

      // Subtle realistic telemetry fluctuation
      const jitter = Math.round((Math.random() - 0.5) * (j.type === "flight" ? 14 : 6));
      j.speedKmh = Math.max(
        j.type === "flight" ? 680 : 60,
        Math.min(j.cruiseSpeedKmh + 25, j.cruiseSpeedKmh + jitter)
      );

      if (j.type === "flight") {
        if (j.progress > 0.86) {
          const descentRatio = Math.max(0.05, (1 - j.progress) / 0.14);
          j.altitudeFt = Math.round(35000 * descentRatio);
        } else {
          const altJitter = Math.round((Math.random() - 0.5) * 400);
          j.altitudeFt = Math.max(30000, Math.min(41000, (j.altitudeFt || 35000) + altJitter));
        }
      } else {
        updateNextStation(j);
      }

      if (j.progress >= 1) {
        completeJourney(j);
      } else if (state.tickCount % 16 === 0 && Math.random() < 0.25) {
        addEvent(
          j,
          j.type === "flight"
            ? `Position update: FL${Math.round(j.altitudeFt / 100)}, ground speed ${j.speedKmh} km/h.`
            : `Passed signal block at ${j.speedKmh} km/h; next stop ${j.nextStation}.`
        );
      }
    });

    renderAll();
  }

  // ── Full Render ─────────────────────────────────────────
  function renderAll() {
    const filtered = getFilteredJourneys();
    renderStats();
    renderMapOverlay(filtered);
    renderCards(filtered);
    renderDetail();
  }

  function syncFilterButtons() {
    dom.modeTabs.forEach((btn) => {
      const active = btn.dataset.mode === state.mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    dom.statusChips.forEach((chip) => {
      chip.classList.toggle("active", chip.dataset.status === state.status);
    });
  }

  // ── Theme Handling ──────────────────────────────────────
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    dom.moonIcon.classList.toggle("hidden", theme === "dark");
    dom.sunIcon.classList.toggle("hidden", theme !== "dark");
    try {
      localStorage.setItem(STORAGE_THEME, theme);
    } catch {
      // ignore
    }
  }

  // ── Wire Events ─────────────────────────────────────────
  function bindEvents() {
    dom.themeToggleBtn.addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme");
      applyTheme(cur === "dark" ? "light" : "dark");
    });

    dom.toggleSimBtn.addEventListener("click", () => {
      state.simRunning = !state.simRunning;
      dom.pauseIcon.classList.toggle("hidden", !state.simRunning);
      dom.playIcon.classList.toggle("hidden", state.simRunning);
      dom.liveDot.classList.toggle("paused", !state.simRunning);
      dom.liveStatusText.textContent = state.simRunning ? "LIVE SIM" : "PAUSED";
      showToast(state.simRunning ? "Simulation resumed" : "Simulation paused");
    });

    dom.speedSelect.addEventListener("change", (e) => {
      state.simSpeed = Number(e.target.value) || 5;
      showToast(`Simulation speed set to ${state.simSpeed}×`);
    });

    dom.brandHome.addEventListener("click", () => {
      state.mode = "all";
      state.status = "all";
      state.query = "";
      dom.searchInput.value = "";
      dom.clearSearchBtn.classList.add("hidden");
      syncFilterButtons();
      renderAll();
    });

    dom.modeTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        state.mode = tab.dataset.mode;
        syncFilterButtons();
        renderAll();
      });
    });

    dom.statusChips.forEach((chip) => {
      chip.addEventListener("click", () => {
        state.status = chip.dataset.status;
        syncFilterButtons();
        renderAll();
      });
    });

    dom.searchInput.addEventListener("input", (e) => {
      state.query = e.target.value;
      dom.clearSearchBtn.classList.toggle("hidden", !state.query);
      renderAll();
    });

    dom.clearSearchBtn.addEventListener("click", () => {
      state.query = "";
      dom.searchInput.value = "";
      dom.clearSearchBtn.classList.add("hidden");
      dom.searchInput.focus();
      renderAll();
    });

    dom.searchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = dom.searchInput.value.trim();
      if (!q) return;
      const filtered = getFilteredJourneys();
      if (filtered.length > 0) {
        selectJourney(filtered[0].id, true);
      } else {
        // Default to flight if letters included, else train
        const guessType = /[a-zA-Z]/.test(q) ? "flight" : "train";
        createCustomJourney(q, guessType);
      }
    });

    dom.sampleBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = btn.dataset.quick;
        state.mode = "all";
        state.status = "all";
        state.query = val;
        dom.searchInput.value = val;
        dom.clearSearchBtn.classList.remove("hidden");
        syncFilterButtons();
        selectJourney(val, true);
      });
    });

    dom.createCustomFlight.addEventListener("click", () => {
      createCustomJourney(state.query, "flight");
    });

    dom.createCustomTrain.addEventListener("click", () => {
      createCustomJourney(state.query, "train");
    });

    dom.resetFiltersBtn.addEventListener("click", () => {
      state.mode = "all";
      state.status = "all";
      state.query = "";
      dom.searchInput.value = "";
      dom.clearSearchBtn.classList.add("hidden");
      syncFilterButtons();
      renderAll();
    });
  }

  // ── Bootstrap ───────────────────────────────────────────
  function init() {
    let savedTheme = "light";
    try {
      const stored = localStorage.getItem(STORAGE_THEME);
      if (stored === "dark" || stored === "light") savedTheme = stored;
    } catch {
      // ignore
    }
    applyTheme(savedTheme);

    // Honor ?id=... URL param if present
    const params = new URLSearchParams(window.location.search);
    const urlId = params.get("id");
    if (urlId && state.journeys.some((j) => j.id.toLowerCase() === urlId.toLowerCase())) {
      const match = state.journeys.find((j) => j.id.toLowerCase() === urlId.toLowerCase());
      state.selectedId = match.id;
    }

    initWorldMapBase();
    bindEvents();
    dom.simClock.textContent = fullClockStr();
    renderAll();

    // Real-time simulation interval
    setInterval(tickSimulation, 1000);
  }

  init();
})();