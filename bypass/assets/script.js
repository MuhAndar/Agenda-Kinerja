function initBypass() {
  // 1. Jalankan semua fungsi data langsung (tanpa nunggu interaksi)
  updateClock();
  fetchAgenda();
  fetchSettings();
  fetchWeather();

  // 2. Pasang pendengar "Interaksi Pertama" dari Remote
  const startInteraction = () => {
    const music = document.getElementById("bg-music");

    // Lepas Mute dan Play
    music.muted = false;
    music.play().catch((e) => console.log("Menunggu gesture..."));

    // Coba Fullscreen
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen();
    }

    // Hilangkan petunjuk status
    document.getElementById("status-guide").style.display = "none";

    // Hapus event listener setelah sekali dipicu agar tidak berat
    window.removeEventListener("keydown", startInteraction);
    window.removeEventListener("click", startInteraction);
  };

  // Tizen Remote mengirimkan sinyal 'keydown' untuk tombol volume/arah
  window.addEventListener("keydown", startInteraction);
  window.addEventListener("click", startInteraction);
}

// CONFIGURATION
const config = {
  sheetURL:
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vT6qQu61RKy_C2aemS-RSu7U2K4OuLK0cuepfw0rQZHP9P0g0ExQz6XS7kWdEd55dAHTykvxxwbcqis/pub?gid=1644304452&single=true&output=csv",
  settingsURL:
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vT6qQu61RKy_C2aemS-RSu7U2K4OuLK0cuepfw0rQZHP9P0g0ExQz6XS7kWdEd55dAHTykvxxwbcqis/pub?gid=1847754061&single=true&output=csv",
  appsScriptURL: "https://script.google.com/macros/s/AKfycbyvDFWfdLZoVpg5keWICd1k1PwnHT34kozYTZA7Ji4MGqgh_npHTJm1hxo38py2LYVQ/exec",
  weatherKey: "409e661252f865db1288a244302f2f83",
  city: "Makassar",
};

// State Data Global
let dataAgenda = { hariIni: [], besok: [], mendatang: [] };
let currentIndex = { hariIni: 0, besok: 0, mendatang: 0 };

// 1. FUNGSI START & FULLSCREEN
function startDS() {
  document.getElementById("overlay").style.display = "none";
  const music = document.getElementById("bg-music");
  music.volume = 0.2;
  music.play();
  if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
}

// 2. JAM & TANGGAL
function updateClock() {
  const now = new Date();
  document.getElementById("current-date").innerText = now.toLocaleDateString("id-ID", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  document.getElementById("current-time").innerText = now.toLocaleTimeString("id-ID", { hour12: false });
}

// 3. AMBIL DATA DARI SHEETS
// 3. AMBIL DATA DARI SHEETS
async function fetchAgenda() {
  try {
    const response = await fetch(`${config.sheetURL}&t=${Date.now()}`);
    const csvData = await response.text();
    const rows = csvData
      .split("\n")
      .map((r) => r.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/))
      .slice(1);

    // FIX: Gunakan locale 'sv-SE' (format YYYY-MM-DD) dengan timezone Makassar
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Makassar" });

    const tomorrowDate = new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrowStr = tomorrowDate.toLocaleDateString("sv-SE", { timeZone: "Asia/Makassar" });

    console.log("Sistem mendeteksi Hari Ini:", today); // Untuk debug di console

    // Simpan data lama untuk perbandingan index
    const prevCounts = {
      hariIni: dataAgenda.hariIni.length,
      besok: dataAgenda.besok.length,
      mendatang: dataAgenda.mendatang.length,
    };

    // Reset dan Isi Data Baru
    dataAgenda = { hariIni: [], besok: [], mendatang: [] };

    rows.forEach((cols) => {
      if (cols.length < 7) return;
      const tgl = cols[1]?.replace(/"/g, "").trim();

      if (tgl === today) {
        dataAgenda.hariIni.push(cols);
      } else if (tgl === tomorrowStr) {
        dataAgenda.besok.push(cols);
      } else if (tgl > tomorrowStr) {
        dataAgenda.mendatang.push(cols);
      }
    });

    // Validasi Index agar tidak undefined saat rotasi
    if (dataAgenda.hariIni.length < prevCounts.hariIni) currentIndex.hariIni = 0;
    if (dataAgenda.besok.length < prevCounts.besok) currentIndex.besok = 0;
    if (dataAgenda.mendatang.length < prevCounts.mendatang) currentIndex.mendatang = 0;

    renderAllCards();
  } catch (e) {
    console.error("Fetch Error:", e);
  }
}
// 4. RENDER KE LAYAR
function renderAllCards() {
  updateCard("container-hari-ini", dataAgenda.hariIni, "hariIni");
  updateCard("container-besok", dataAgenda.besok, "besok");
  updateCard("container-mendatang", dataAgenda.mendatang, "mendatang");
}

function updateCard(containerId, list, type) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (list.length === 0) {
    container.innerHTML = "<div class='card-empty' style='opacity:0.3; font-style:italic;'>Tidak ada agenda</div>";
    return;
  }

  // Pastikan index tidak melampaui panjang list
  if (currentIndex[type] >= list.length) currentIndex[type] = 0;

  const item = list[currentIndex[type]];
  const pihak = item[5]?.replace(/"/g, "").trim() || "Internal";
  const typeClass = pihak.toLowerCase().includes("internal") ? "internal" : "external";

  // Khusus 'mendatang' tampilkan tanggal
  const infoTanggal =
    type === "mendatang" ? `<div style="color: #adb5bd; font-size: 1rem; margin-bottom: 10px; font-weight:bold;">📅 ${item[1].replace(/"/g, "")}</div>` : "";

  container.innerHTML = `
        <div class="rotator-content">
            <div class="agenda-time-pill">${item[2]} - ${item[3]}</div>
            ${infoTanggal}
            <div class="agenda-title">${item[4].replace(/"/g, "")}</div>
            <div class="agenda-location">📍 ${item[7].replace(/"/g, "")}</div>
            <div style="margin-top:10px;">
                <span class="badge-type ${typeClass}">${pihak}</span>
                <span style="color:#adb5bd; font-size:0.9rem;">${item[6].replace(/"/g, "")}</span>
            </div>
            ${list.length > 1 ? `<div style="position:absolute; bottom:10px; left:0; right:0; font-size:0.7rem; opacity:0.4;">Agenda ${currentIndex[type] + 1} dari ${list.length}</div>` : ""}
        </div>
    `;

  // Siapkan index untuk putaran berikutnya
  currentIndex[type] = (currentIndex[type] + 1) % list.length;
}

// 5. FITUR PENDUKUNG (TOGGLE, WEATHER, SETTINGS)
async function toggleStatus() {
  const el = document.getElementById("leader-status");
  const statusBaru = el.classList.contains("status-in") ? "TIDAK ADA" : "ADA";
  el.innerText = statusBaru === "ADA" ? "PIMPINAN ADA DI TEMPAT" : "PIMPINAN TIDAK ADA DI TEMPAT";
  el.className = `status-indicator ${statusBaru === "ADA" ? "status-in" : "status-out"}`;
  try {
    await fetch(`${config.appsScriptURL}?status=${encodeURIComponent(statusBaru)}`, { mode: "no-cors" });
  } catch (e) {}
}

async function fetchSettings() {
  try {
    const response = await fetch(`${config.settingsURL}&t=${Date.now()}`);
    const csvData = await response.text();
    const rows = csvData.split("\n").map((r) => r.split(","));
    const marqueeText = rows[1][1]?.replace(/"/g, "").trim();
    if (marqueeText) document.getElementById("footer-text").innerText = marqueeText;
  } catch (e) {}
}

async function fetchWeather() {
  try {
    const res = await fetch(`https://api.openweathermap.org/data/2.5/weather?q=${config.city}&units=metric&lang=id&appid=${config.weatherKey}`);
    const data = await res.json();
    document.getElementById("temp").innerText = `${Math.round(data.main.temp)}°C`;
    document.getElementById("weather-desc").innerText = data.weather[0].description.toUpperCase();
    document.getElementById("weather-icon").innerHTML = `<img src="http://openweathermap.org/img/wn/${data.weather[0].icon}@2x.png" width="80">`;
  } catch (e) {}
}

function checkConnection() {
  fetchAgenda();
  fetchSettings();
  fetchWeather();
  alert("Sinkronisasi data dipicu manual.");
}

// INTERVALS
setInterval(renderAllCards, 8000); // Rotasi tampilan tiap 8 detik
setInterval(updateClock, 1000);
setInterval(fetchAgenda, 60000); // Ambil data baru dari Sheets tiap 1 menit
setInterval(fetchSettings, 60000);
setInterval(fetchWeather, 600000);

// Inisialisasi
updateClock();
fetchAgenda();
fetchSettings();
fetchWeather();
