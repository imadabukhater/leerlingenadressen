const DATA_SOURCES = [
  { url: "Officieleleerlingen2_verrijkt_powerbi.csv", schooljaar: "2025-2026", color: "#8a6d3b" },
  { url: "Officieleleerlingen_2026_2027_verrijkt.csv", schooljaar: "2026-2027", color: "#2f5f5d" },
];
const MAP_START = [51.05, 3.72];
const MAP_ZOOM = 11;

const map = L.map("map", { zoomControl: true }).setView(MAP_START, MAP_ZOOM);
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: "&copy; OpenStreetMap contributors",
}).addTo(map);

const statusEl = document.getElementById("status");
const legendEl = document.getElementById("legend");
const statsCardsEl = document.getElementById("stats-cards");
const statsGemeenteTable = document.getElementById("stats-gemeente-table");
const statsRichtingTable = document.getElementById("stats-richting-table");
const filterEls = {
  schooljaar: document.getElementById("filter-schooljaar"),
  klasse: document.getElementById("filter-klasse"),
  year: document.getElementById("filter-year"),
  richting: document.getElementById("filter-richting"),
  klascode: document.getElementById("filter-klascode"),
  gemeente: document.getElementById("filter-gemeente"),
};
const resetBtn = document.getElementById("reset-filters");

let allRows = [];
let markers = L.layerGroup().addTo(map);

function parseKlascode(value) {
  if (!value) {
    return { year: "", richting: "", klasse: "" };
  }
  const text = String(value).trim();
  const match = text.match(/^(\d+)(.*)$/);
  if (!match) {
    return { year: "", richting: text, klasse: "" };
  }
  const year = match[1];
  const rest = match[2];
  let richting = rest;
  let klasse = "";
  if (rest.length >= 2) {
    const last = rest.slice(-1);
    const before = rest.slice(-2, -1);
    if (/[a-z]/.test(last) && /[A-Z]/.test(before)) {
      klasse = last;
      richting = rest.slice(0, -1);
    }
  }
  return { year, richting, klasse };
}

function getGemeente(value) {
  if (!value) return "";
  const text = String(value).trim();
  const parts = text.split(/\s+/);
  if (parts.length <= 1) return text;
  return parts.slice(1).join(" ");
}

function normalizeNumber(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const text = String(value).replace(",", ".");
  const num = Number(text);
  return Number.isFinite(num) ? num : null;
}

function uniqueSorted(values) {
  return Array.from(new Set(values.filter(Boolean))).sort((a, b) =>
    a.localeCompare(b, "nl", { numeric: true })
  );
}

function fillSelect(select, values) {
  select.querySelectorAll("option:not(:first-child)").forEach((opt) => opt.remove());
  values.forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
  });
}

function updateFilters(rows) {
  fillSelect(filterEls.schooljaar, uniqueSorted(rows.map((row) => row.schooljaar)));
  fillSelect(filterEls.klasse, uniqueSorted(rows.map((row) => row.klasse)));
  fillSelect(filterEls.year, uniqueSorted(rows.map((row) => row.year)));
  fillSelect(filterEls.richting, uniqueSorted(rows.map((row) => row.richting)));
  fillSelect(filterEls.klascode, uniqueSorted(rows.map((row) => row.klascode)));
  fillSelect(filterEls.gemeente, uniqueSorted(rows.map((row) => row.gemeente)));
}

function renderLegend() {
  legendEl.innerHTML = DATA_SOURCES.map(
    (source) =>
      `<span class="swatch"><span class="dot" style="background:${source.color}"></span>${source.schooljaar}</span>`
  ).join("");
}

function countBy(rows, key) {
  const counts = new Map();
  rows.forEach((row) => {
    const value = row[key];
    if (!value) return;
    counts.set(value, (counts.get(value) || 0) + 1);
  });
  return counts;
}

function renderStats(rows) {
  const perSchooljaar = DATA_SOURCES.map((source) => ({
    source,
    rows: rows.filter((row) => row.schooljaar === source.schooljaar),
  }));

  statsCardsEl.innerHTML = perSchooljaar
    .map(({ source, rows: yearRows }, i) => {
      const prev = perSchooljaar[i - 1];
      let deltaHtml = "";
      if (prev) {
        const delta = yearRows.length - prev.rows.length;
        const sign = delta > 0 ? "+" : "";
        const cls = delta > 0 ? "up" : delta < 0 ? "down" : "";
        deltaHtml = `<div class="delta ${cls}">${sign}${delta} t.o.v. ${prev.source.schooljaar}</div>`;
      }
      return (
        `<div class="card" style="border-top: 3px solid ${source.color}">` +
        `<div class="label">${source.schooljaar}</div>` +
        `<div class="value">${yearRows.length}</div>` +
        `${deltaHtml}</div>`
      );
    })
    .join("");

  renderComparisonTable(statsGemeenteTable, rows, "gemeente", "Gemeente", 10);
  renderComparisonTable(statsRichtingTable, rows, "richting", "Richting", 20);
}

function renderComparisonTable(table, rows, key, label, limit) {
  const perSchooljaarCounts = DATA_SOURCES.map((source) =>
    countBy(
      rows.filter((row) => row.schooljaar === source.schooljaar),
      key
    )
  );

  const totals = new Map();
  perSchooljaarCounts.forEach((counts) => {
    counts.forEach((count, name) => {
      totals.set(name, (totals.get(name) || 0) + count);
    });
  });

  const sortedNames = Array.from(totals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name]) => name);

  const thead = table.querySelector("thead");
  const tbody = table.querySelector("tbody");

  thead.innerHTML =
    `<tr><th>${label}</th>` +
    DATA_SOURCES.map((source) => `<th class="num">${source.schooljaar}</th>`).join("") +
    `</tr>`;

  tbody.innerHTML = sortedNames
    .map((name) => {
      const cells = perSchooljaarCounts
        .map((counts) => `<td class="num">${counts.get(name) || 0}</td>`)
        .join("");
      return `<tr><td>${name}</td>${cells}</tr>`;
    })
    .join("");
}

function applyFilters() {
  const criteria = {
    schooljaar: filterEls.schooljaar.value,
    klasse: filterEls.klasse.value,
    year: filterEls.year.value,
    richting: filterEls.richting.value,
    klascode: filterEls.klascode.value,
    gemeente: filterEls.gemeente.value,
  };

  const filtered = allRows.filter((row) => {
    return (
      (!criteria.schooljaar || row.schooljaar === criteria.schooljaar) &&
      (!criteria.klasse || row.klasse === criteria.klasse) &&
      (!criteria.year || row.year === criteria.year) &&
      (!criteria.richting || row.richting === criteria.richting) &&
      (!criteria.klascode || row.klascode === criteria.klascode) &&
      (!criteria.gemeente || row.gemeente === criteria.gemeente)
    );
  });

  markers.clearLayers();
  filtered.forEach((row) => {
    if (row.lat === null || row.lon === null) return;
    const popup = [
      `Schooljaar: ${row.schooljaar}`,
      row.klascode ? `Klascode: ${row.klascode}` : null,
      row.gemeente ? `Gemeente: ${row.gemeente}` : null,
    ]
      .filter(Boolean)
      .join("<br />");

    L.circleMarker([row.lat, row.lon], {
      radius: 6,
      color: row.color,
      fillColor: row.color,
      fillOpacity: 0.7,
      weight: 1,
    })
      .bindPopup(popup)
      .addTo(markers);
  });

  statusEl.textContent = `Showing ${filtered.length} / ${allRows.length} rows`;

  // stats always compare all schooljaren, ignoring the schooljaar filter itself
  const statsRows = allRows.filter((row) => {
    return (
      (!criteria.klasse || row.klasse === criteria.klasse) &&
      (!criteria.year || row.year === criteria.year) &&
      (!criteria.richting || row.richting === criteria.richting) &&
      (!criteria.klascode || row.klascode === criteria.klascode) &&
      (!criteria.gemeente || row.gemeente === criteria.gemeente)
    );
  });
  renderStats(statsRows);
}

function resetFilters() {
  Object.values(filterEls).forEach((el) => {
    el.value = "";
  });
  applyFilters();
}

Object.values(filterEls).forEach((el) => {
  el.addEventListener("change", applyFilters);
});
resetBtn.addEventListener("click", resetFilters);

statusEl.textContent = "Loading data...";
renderLegend();

function loadSource(source) {
  return new Promise((resolve) => {
    Papa.parse(source.url, {
      download: true,
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const rows = results.data || [];
        const parsedRows = rows
          .map((row) => {
            const klascode = row["Klascode"] || "";
            const parsed = parseKlascode(klascode);
            const gemeente = getGemeente(
              row["Officiële Postcode/Gemeente"] || row["Officiele Postcode/Gemeente"] || ""
            );
            const lat = normalizeNumber(row["latitude"]);
            const lon = normalizeNumber(row["longitude"]);
            return {
              klascode,
              adres: row["Officieel Adres"] || "",
              gemeente,
              lat,
              lon,
              year: parsed.year,
              richting: parsed.richting,
              klasse: parsed.klasse,
              schooljaar: source.schooljaar,
              color: source.color,
            };
          })
          .filter((row) => row.klascode);
        resolve(parsedRows);
      },
      error: () => resolve([]),
    });
  });
}

Promise.all(DATA_SOURCES.map(loadSource)).then((results) => {
  allRows = results.flat();
  if (!allRows.length) {
    statusEl.textContent = "Failed to load data.";
    return;
  }
  updateFilters(allRows);
  applyFilters();
});
