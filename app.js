const DATA_URL = "data/Officieleleerlingen2_verrijkt.csv";
const MAP_START = [51.05, 3.72];
const MAP_ZOOM = 11;

const map = L.map("map", { zoomControl: true }).setView(MAP_START, MAP_ZOOM);
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: "&copy; OpenStreetMap contributors",
}).addTo(map);

const statusEl = document.getElementById("status");
const filterEls = {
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
  fillSelect(filterEls.klasse, uniqueSorted(rows.map((row) => row.klasse)));
  fillSelect(filterEls.year, uniqueSorted(rows.map((row) => row.year)));
  fillSelect(filterEls.richting, uniqueSorted(rows.map((row) => row.richting)));
  fillSelect(filterEls.klascode, uniqueSorted(rows.map((row) => row.klascode)));
  fillSelect(filterEls.gemeente, uniqueSorted(rows.map((row) => row.gemeente)));
}

function applyFilters() {
  const criteria = {
    klasse: filterEls.klasse.value,
    year: filterEls.year.value,
    richting: filterEls.richting.value,
    klascode: filterEls.klascode.value,
    gemeente: filterEls.gemeente.value,
  };

  const filtered = allRows.filter((row) => {
    return (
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
      `<strong>${row.naam}</strong>`,
      row.klascode ? `Klascode: ${row.klascode}` : null,
      row.adres ? `Adres: ${row.adres}` : null,
      row.gemeente ? `Gemeente: ${row.gemeente}` : null,
    ]
      .filter(Boolean)
      .join("<br />");

    L.circleMarker([row.lat, row.lon], {
      radius: 6,
      color: "#2f5f5d",
      fillColor: "#2f5f5d",
      fillOpacity: 0.7,
      weight: 1,
    })
      .bindPopup(popup)
      .addTo(markers);
  });

  statusEl.textContent = `Showing ${filtered.length} / ${allRows.length} rows`;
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

Papa.parse(DATA_URL, {
  download: true,
  header: true,
  skipEmptyLines: true,
  complete: (results) => {
    const rows = results.data || [];
    allRows = rows
      .map((row) => {
        const klascode = row["Klascode"] || "";
        const parsed = parseKlascode(klascode);
        const gemeente = getGemeente(
          row["Officiële Postcode/Gemeente"] || row["Officiele Postcode/Gemeente"] || ""
        );
        const lat = normalizeNumber(row["latitude"]);
        const lon = normalizeNumber(row["longitude"]);
        return {
          naam: row["Naam en voornaam"] || "",
          klascode,
          adres: row["Officieel Adres"] || "",
          gemeente,
          lat,
          lon,
          year: parsed.year,
          richting: parsed.richting,
          klasse: parsed.klasse,
        };
      })
      .filter((row) => row.naam && row.klascode);

    updateFilters(allRows);
    applyFilters();
  },
  error: () => {
    statusEl.textContent = "Failed to load data.";
  },
});
