// ==========================================
// CONFIGURATION (SECURE: All API keys & sheet URLs are protected in proxy.php)
// ==========================================
var config = {
    city: "Makassar",
    duration: 30, // Waktu tayang per slide (detik)
    mode: "full"  // 'full' (Eksekutif: semua tampilan) atau 'lite' (Basement: tanpa kepegawaian & status pimpinan)
};

var serverTimeOffset = 0;
const WITA_OFFSET_MS = 8 * 60 * 60 * 1000;

async function fetchAppConfig() {
    const urlParams = new URLSearchParams(window.location.search);
    const urlMode = urlParams.get('mode');

    try {
        const reqStart = Date.now();
        const res = await fetch("proxy.php?action=config&t=" + reqStart);
        if (res.ok) {
            const data = await res.json();
            const reqEnd = Date.now();
            if (typeof data.serverTimeMs === 'number') {
                serverTimeOffset = data.serverTimeMs - Math.round((reqStart + reqEnd) / 2);
                updateClock();
            }
            if (data.mode) config.mode = data.mode;
            if (data.city) config.city = data.city;
            if (data.duration) config.duration = data.duration;
        }
    } catch (e) {
        console.warn("Using default config, proxy config fetch failed:", e);
    }

    // Parameter URL memiliki prioritas tertinggi (?mode=lite atau ?mode=full)
    if (urlMode) {
        config.mode = urlMode.toLowerCase();
    }

    applyMode();
}

function applyMode() {
    if (config.mode === 'lite') {
        console.log("[SYSTEM] Mode LITE aktif (Tampilan Basement: tanpa statistik kepegawaian & status pimpinan)");
        // 1. Sembunyikan status pimpinan di sidebar
        const statusWrapper = document.querySelector('.status-wrapper');
        if (statusWrapper) statusWrapper.style.display = 'none';

        // 2. Hapus view stats agar rotasi dan navigasi melewatinya secara mulus
        const statsView = document.getElementById('view-stats');
        if (statsView) statsView.remove();
    } else {
        console.log("[SYSTEM] Mode FULL aktif (Tampilan Eksekutif: semua view aktif)");
    }
}

// Cek parameter URL secara langsung agar render instan tanpa flicker
const initialUrlParams = new URLSearchParams(window.location.search);
if (initialUrlParams.get('mode')) {
    config.mode = initialUrlParams.get('mode').toLowerCase();
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', applyMode);
    } else {
        applyMode();
    }
}

// ==========================================
// STATE VARIABLES
// ==========================================
var dataAgenda = { hariIni: [], besok: [], mendatang: [] };
var currentIndex = { hariIni: 0, besok: 0, mendatang: 0 };
var pdfList = [];
var pubList = [];
var morningList = [];
var bangkomData = { reached: 0, notReached: 0 };
var pegawaiData = { PNS: 0, PPPK: 0, JFT: 0, JFU: 0, Struktural: 0 };
var jabatanData = {};

var currentPubIndex = -1;
var currentState = 'AGENDA';
var currentPdfIndex = -1;
var timeLeft = config.duration;
var rotationIntervalId = null;
var isPaused = false;
var currentZoom = 1.0;

function getServerNow() {
    return new Date(Date.now() + serverTimeOffset);
}

function getMakassarParts(date = getServerNow(), offsetDays = 0) {
    const witaMs = date.getTime() + WITA_OFFSET_MS + (offsetDays * 86400000);
    const d = new Date(witaMs);
    return {
        year: d.getUTCFullYear(),
        month: d.getUTCMonth() + 1,
        day: d.getUTCDate(),
        hours: d.getUTCHours(),
        minutes: d.getUTCMinutes(),
        seconds: d.getUTCSeconds(),
        weekday: d.getUTCDay()
    };
}

// Helper: Dapatkan tanggal YYYY-MM-DD sesuai zona waktu Makassar (WITA, UTC+8)
// Menggunakan kalkulasi UTC+8 langsung agar tidak bergantung pada dukungan locale/timezone browser TV
function getMakassarDate(offsetDays = 0) {
    const p = getMakassarParts(getServerNow(), offsetDays);
    const month = String(p.month).padStart(2, '0');
    const day = String(p.day).padStart(2, '0');
    return `${p.year}-${month}-${day}`;
}

function getFormattedDate(date) {
    var d = new Date(date);
    var month = '' + (d.getMonth() + 1);
    var day = '' + d.getDate();
    var year = d.getFullYear();
    if (month.length < 2) month = '0' + month;
    if (day.length < 2) day = '0' + day;
    return [year, month, day].join('-');
}

// ==========================================
// SYSTEM LOGIC & INITIALIZATION
// ==========================================
function startDS() {
    var overlay = document.getElementById("overlay");
    if (overlay) overlay.style.display = "none";

    var music = document.getElementById("bg-music");
    if (music) {
        music.volume = 0.2;
        music.play().catch(e => console.log('Audio autoplay prevented:', e));
    }

    if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => { });
    }

    if (pdfList.length === 0) {
        loadPDFs();
    } else {
        startRotationCycle();
    }
}

function updateClock() {
    const days = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    const months = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    const p = getMakassarParts(getServerNow());

    var dateEl = document.getElementById("current-date");
    var timeEl = document.getElementById("current-time");
    if (dateEl) dateEl.innerText = `${days[p.weekday]}, ${p.day} ${months[p.month - 1]} ${p.year}`;
    if (timeEl) {
        const hh = String(p.hours).padStart(2, '0');
        const mm = String(p.minutes).padStart(2, '0');
        const ss = String(p.seconds).padStart(2, '0');
        timeEl.innerText = `${hh}:${mm}:${ss}`;
    }
}

// ==========================================
// AGENDA LOGIC (via proxy.php)
// ==========================================
async function fetchAgenda() {
    try {
        const response = await fetch("proxy.php?action=agenda&t=" + Date.now());
        if (!response.ok) throw new Error("Gagal mengambil data agenda");
        const csvData = await response.text();

        const rows = csvData.split("\n").map(function (r) {
            return r.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(col => (col || "").replace(/\r/g, ""));
        }).slice(1);

        const todayStr = getMakassarDate(0);
        const tomorrowStr = getMakassarDate(1);

        dataAgenda = { hariIni: [], besok: [], mendatang: [] };

        rows.forEach(function (cols) {
            if (cols.length < 8) return;
            var tglMulai = (cols[1] || "").replace(/"/g, "").trim();
            var tglSelesai = (cols[2] || "").replace(/"/g, "").trim();

            if (todayStr >= tglMulai && todayStr <= tglSelesai) {
                dataAgenda.hariIni.push(cols);
            } else if (tomorrowStr >= tglMulai && tomorrowStr <= tglSelesai) {
                dataAgenda.besok.push(cols);
            } else if (tglMulai > tomorrowStr) {
                dataAgenda.mendatang.push(cols);
            }
        });

        renderAllCards();
    } catch (err) {
        console.error("fetchAgenda error:", err);
    }
}

function updateCard(containerId, list, type) {
    var container = document.getElementById(containerId);
    if (!container) return;

    if (!list || list.length === 0) {
        container.innerHTML = "<div class='card-empty' style='opacity:0.3; font-style:italic;'>Tidak ada agenda</div>";
        return;
    }

    if (currentIndex[type] >= list.length) currentIndex[type] = 0;
    var item = list[currentIndex[type]];

    var waktu = (item[3] || "").replace(/"/g, "").trim() + " - " + (item[4] || "").replace(/"/g, "").trim();
    var judul = (item[5] || "").replace(/"/g, "").trim();
    var pihak = (item[6] || "").replace(/"/g, "").trim() || "Internal";
    var instansi = (item[7] || "").replace(/"/g, "").trim();
    var lokasi = (item[8] || "").replace(/"/g, "").trim();
    var typeClass = pihak.toLowerCase().indexOf("internal") !== -1 ? "internal" : "external";

    var infoTanggal = "";
    var t1 = (item[1] || "").replace(/"/g, "").trim();
    var t2 = (item[2] || "").replace(/"/g, "").trim();
    if (type === "mendatang" || t1 !== t2) {
        infoTanggal = "<div style='color: #adb5bd; font-size: 0.9rem; margin-bottom: 10px; font-weight:bold;'>📅 " + (t1 === t2 ? t1 : t1 + ' s/d ' + t2) + "</div>";
    }

    container.innerHTML = '<div class="rotator-content">' +
        '<div class="agenda-time-pill">' + waktu + '</div>' +
        infoTanggal +
        '<div class="agenda-title">' + judul + '</div>' +
        '<div class="agenda-location">📍 ' + lokasi + '</div>' +
        '<div style="margin-top:10px;">' +
        '<span class="badge-type ' + typeClass + '">' + pihak + '</span>' +
        '<span style="color:#adb5bd; font-size:0.9rem; margin-left:5px;"> - ' + instansi + '</span>' +
        '</div>' +
        (list.length > 1 ? '<div style="position:absolute; bottom:10px; left:0; right:0; font-size:0.7rem; opacity:0.4;">Agenda ' + (currentIndex[type] + 1) + ' dari ' + list.length + '</div>' : '') +
        '</div>';

    currentIndex[type] = (currentIndex[type] + 1) % list.length;
}

function renderAllCards() {
    updateCard("container-hari-ini", dataAgenda.hariIni, "hariIni");
    updateCard("container-besok", dataAgenda.besok, "besok");
    updateCard("container-mendatang", dataAgenda.mendatang, "mendatang");
}

// ==========================================
// PUBLIKASI LOGIC (Strict 7-Days Filter)
// ==========================================
function parseCSV(str) {
    const arr = [];
    let quote = false;
    let row = 0, col = 0;
    for (let c = 0; c < str.length; c++) {
        let cc = str[c], nc = str[c + 1];
        arr[row] = arr[row] || [];
        arr[row][col] = arr[row][col] || '';

        if (cc === '"' && quote && nc === '"') { arr[row][col] += cc; ++c; continue; }
        if (cc === '"') { quote = !quote; continue; }
        if (cc === ',' && !quote) { ++col; continue; }
        if (cc === '\n' && !quote) { ++row; col = 0; continue; }
        if (cc === '\r' && !quote) { continue; }
        arr[row][col] += cc;
    }
    return arr;
}

function getRawImageUrl(url) {
    if (!url) return "";
    const match = url.match(/[-\w]{25,}/);
    if (match) {
        return `https://drive.google.com/thumbnail?id=${match[0]}&sz=w1500`;
    }
    return url;
}

function parseFormDate(dateStr) {
    if (!dateStr) return new Date("");
    dateStr = dateStr.toString().trim();

    const parts = dateStr.match(/(\d+)/g);
    if (parts && parts.length >= 3) {
        let firstNum = parseInt(parts[0]);
        let secondNum = parseInt(parts[1]);
        let year = parseInt(parts[2]);
        let hour = parseInt(parts[3] || 0);
        let minute = parseInt(parts[4] || 0);
        let second = parseInt(parts[5] || 0);

        let day, month;
        if (secondNum > 12) {
            month = firstNum;
            day = secondNum;
        } else if (firstNum > 12) {
            day = firstNum;
            month = secondNum;
        } else {
            let nativeDate = new Date(dateStr);
            if (!isNaN(nativeDate.getTime())) return nativeDate;
            month = firstNum;
            day = secondNum;
        }
        return new Date(year, month - 1, day, hour, minute, second);
    }
    return new Date(dateStr);
}

async function fetchPublications() {
    try {
        const response = await fetch("proxy.php?action=publications&t=" + Date.now());
        if (!response.ok) throw new Error("Gagal mengambil data publikasi");
        const csvText = await response.text();
        const rows = parseCSV(csvText);

        const validPubs = [];
        const now = getServerNow();

        for (let i = 1; i < rows.length; i++) {
            if (rows[i].length < 3) continue;

            let timestampStr = (rows[i][0] || "").trim();
            let caption = (rows[i][1] || "").trim();
            let imageLink = (rows[i][2] || "").trim();

            if (!timestampStr || !imageLink) continue;

            let pubDate = parseFormDate(timestampStr);
            if (!isNaN(pubDate.getTime())) {
                let diffTime = Math.abs(now - pubDate);
                let diffDays = diffTime / (1000 * 60 * 60 * 24);

                // ATURAN KETAT: HANYA simpan jika usianya di bawah atau sama dengan 7 hari (1 minggu)
                if (diffDays <= 7) {
                    validPubs.push({
                        image: getRawImageUrl(imageLink),
                        caption: caption,
                        date: pubDate
                    });
                }
            }
        }

        pubList = validPubs;
        console.log(`[INFO PUBLIKASI] Total Postingan Aktif (<= 7 hari): ${pubList.length}`);
    } catch (err) {
        console.error("Gagal memuat publikasi form: ", err);
    }
}

// ==========================================
// SETTINGS & WEATHER
// ==========================================
async function fetchSettings() {
    try {
        const response = await fetch("proxy.php?action=settings&t=" + Date.now());
        if (!response.ok) return;
        const csvData = await response.text();
        const rows = csvData.split("\n").map(r => r.split(","));
        const marqueeText = rows[1]?.[1]?.replace(/"/g, "").replace(/\r/g, "").trim();
        if (marqueeText) {
            const footerEl = document.getElementById("footer-text");
            if (footerEl) footerEl.innerText = marqueeText;
        }
    } catch (e) {
        console.error("fetchSettings error:", e);
    }
}

async function fetchWeather() {
    try {
        const res = await fetch("proxy.php?action=weather&t=" + Date.now());
        if (!res.ok) return;
        const data = await res.json();

        const tempEl = document.getElementById("temp");
        const descEl = document.getElementById("weather-desc");
        const iconEl = document.getElementById("weather-icon");

        if (tempEl && data.main) tempEl.innerText = Math.round(data.main.temp) + "°C";
        if (descEl && data.weather?.[0]) descEl.innerText = data.weather[0].description.toUpperCase();
        if (iconEl && data.weather?.[0]) {
            const iconUrl = `https://openweathermap.org/img/wn/${data.weather[0].icon}@2x.png`;
            iconEl.innerHTML = `<img src="${iconUrl}" width="80" alt="Cuaca">`;
        }
    } catch (e) {
        console.error("fetchWeather error:", e);
    }
}

// ==========================================
// STATUS PIMPINAN (TOGGLE & SYNC)
// ==========================================
async function toggleStatus() {
    const el = document.getElementById("leader-status");
    if (!el) return;
    const isCurrentlyIn = el.classList.contains("status-in");
    const statusBaru = isCurrentlyIn ? "TIDAK ADA" : "ADA";

    if (statusBaru === "ADA") {
        el.innerText = "PIMPINAN ADA DI TEMPAT";
        el.className = "status-indicator status-in";
    } else {
        el.innerText = "PIMPINAN TIDAK ADA DI TEMPAT";
        el.className = "status-indicator status-out";
    }

    try {
        localStorage.setItem("leader_status", statusBaru);
    } catch (e) { }

    try {
        await fetch("proxy.php?action=status&status=" + encodeURIComponent(statusBaru), { mode: "no-cors" });
    } catch (e) {
        console.error("Gagal sinkron status pimpinan:", e);
    }
}

function restoreLeaderStatus() {
    try {
        const saved = localStorage.getItem("leader_status");
        const el = document.getElementById("leader-status");
        if (saved && el) {
            if (saved === "TIDAK ADA") {
                el.innerText = "PIMPINAN TIDAK ADA DI TEMPAT";
                el.className = "status-indicator status-out";
            } else {
                el.innerText = "PIMPINAN ADA DI TEMPAT";
                el.className = "status-indicator status-in";
            }
        }
    } catch (e) { }
}

function manualSync() {
    fetchAppConfig();
    fetchAgenda();
    fetchWeather();
    fetchSettings();
    fetchPublications();
    fetchMorningPerson();
    if (config.mode !== 'lite') fetchStatsData();
    loadPDFs();

    const syncBtn = document.querySelector(".sync-card button");
    if (syncBtn) {
        const originalText = syncBtn.innerHTML;
        syncBtn.innerHTML = "✅ SINKRONISASI BERHASIL!";
        syncBtn.style.background = "#28a745";
        setTimeout(() => {
            syncBtn.innerHTML = originalText;
            syncBtn.style.background = "";
        }, 3000);
    }
}

// ==========================================
// MORNING PERSON LOGIC
// ==========================================
async function fetchMorningPerson() {
    try {
        const response = await fetch("proxy.php?action=morning&t=" + Date.now());
        if (!response.ok) throw new Error("Gagal mengambil data morning person");
        const csvText = await response.text();
        const rows = parseCSV(csvText);

        const todayMakassar = getMakassarDate(0);
        const validMornings = [];

        for (let i = 1; i < rows.length; i++) {
            if (rows[i].length < 3) continue;

            let timestamp = (rows[i][0] || "").trim();
            let nama = (rows[i][1] || "").trim();
            let foto = (rows[i][2] || "").trim();
            let maps = ((rows[i][5] || "")).trim();

            if (!timestamp || !nama) continue;

            let rowDate = parseFormDate(timestamp);

            if (!isNaN(rowDate.getTime())) {
                let rowDateStr = getFormattedDate(rowDate);

                if (rowDateStr === todayMakassar) {
                    let hours = rowDate.getHours().toString().padStart(2, '0');
                    let minutes = rowDate.getMinutes().toString().padStart(2, '0');
                    let jam = `${hours}:${minutes}`;

                    validMornings.push({
                        nama: nama,
                        foto: getRawImageUrl(foto) || foto,
                        jam: jam,
                        maps: maps,
                        rawTime: rowDate.getTime()
                    });
                }
            }
        }

        validMornings.sort((a, b) => a.rawTime - b.rawTime);
        morningList = validMornings.slice(0, 5);

        console.log(`[INFO MORNING PERSON] Total absen hari ini: ${morningList.length}`);
        renderMorningList();
    } catch (e) {
        console.error("Gagal memuat Morning Person:", e);
    }
}

function renderMorningList() {
    const container = document.getElementById('morning-list');
    if (!container) return;

    if (morningList.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding: 40px; color: rgba(255,255,255,0.5); font-style:italic; font-size: 1.5rem;">Belum ada data absensi pagi untuk hari ini.</div>`;
        return;
    }

    let html = '';
    morningList.forEach((person, index) => {
        html += `
        <div class="morning-row">
            <div class="col-rank">#${index + 1}</div>
            <div class="col-foto"><img src="${person.foto}" class="morning-avatar" onerror="this.onerror=null;this.src='assets/logo.png';" alt="Foto"></div>
            <div class="col-nama">${person.nama}</div>
            <div class="col-jam"><span class="morning-time-pill">${person.jam}</span></div>
        </div>
        `;
    });
    container.innerHTML = html;
}

// ==========================================
// STATS / BANGKOM & KEPEGAWAIAN LOGIC
// ==========================================
async function fetchStatsData() {
    if (config.mode === 'lite') return;
    try {
        // 1. Ambil Data Bangkom
        const resBangkom = await fetch("proxy.php?action=bangkom&t=" + Date.now());
        if (resBangkom.ok) {
            const csvBangkom = await resBangkom.text();
            const rowsBangkom = parseCSV(csvBangkom);

            let employeeHours = {};
            for (let i = 1; i < rowsBangkom.length; i++) {
                let row = rowsBangkom[i];
                if (row && row.length >= 5) {
                    let nama = (row[2] || "").trim();
                    let hours = parseInt((row[4] || "").trim()) || 0;
                    if (nama) {
                        if (!employeeHours[nama]) employeeHours[nama] = 0;
                        employeeHours[nama] += hours;
                    }
                }
            }

            let reached = 0;
            let notReached = 0;
            const THRESHOLD = 20; // 20 JP
            for (let nama in employeeHours) {
                if (employeeHours[nama] >= THRESHOLD) reached++;
                else notReached++;
            }
            bangkomData = { reached: reached, notReached: notReached };
        }

        // 2. Ambil Data Pegawai
        const resPegawai = await fetch("proxy.php?action=pegawai&t=" + Date.now());
        if (resPegawai.ok) {
            const csvPegawai = await resPegawai.text();
            if (!csvPegawai.includes("Error") && !csvPegawai.includes("Unauthorized") && csvPegawai.trim() !== "") {
                const rowsPegawai = parseCSV(csvPegawai);
                let komposisi = { 'PNS': 0, 'PPPK': 0, 'JFT': 0, 'JFU': 0, 'Struktural': 0 };
                let jabatanCount = {};

                // Temukan indeks kolom secara dinamis dan aman dari header sheet data pegawai
                // Cari baris header yang memuat setidaknya 2 kata kunci utama (mencegah salah deteksi baris judul sheet)
                let headerRowIndex = -1;
                for (let r = 0; r < Math.min(10, rowsPegawai.length); r++) {
                    const row = rowsPegawai[r] || [];
                    const rowStr = row.map(c => (c || "").toUpperCase()).join(" ");
                    if ((rowStr.includes("NAMA LENGKAP") || rowStr.includes("NIP") || rowStr.includes("GELAR")) &&
                        (rowStr.includes("JABATAN") || rowStr.includes("STATUS") || rowStr.includes("SIMPATIK"))) {
                        headerRowIndex = r;
                        break;
                    }
                }

                // Fallback pencarian baris jika belum ketemu
                if (headerRowIndex === -1) {
                    headerRowIndex = rowsPegawai.findIndex(r => r.some(c => c && c.toUpperCase().includes("SIMPATIK")));
                }
                if (headerRowIndex === -1 && rowsPegawai.length > 2) headerRowIndex = 2;

                // Indeks Default Teruji (Fallback aman jika deteksi kolom dinamis tidak menemukan kolom tertentu)
                let colNama = 2;      // Nama Lengkap
                let colJabatan = 7;   // Jabatan (SIMPATIK)
                let colStatus = 8;    // Status Kepegawaian (PNS/PPPK)
                let colKategori = 10; // Kategori Jabatan (JFT/JFU/Struktural)
                let colAktif = 29;    // AKTIF

                if (headerRowIndex !== -1 && rowsPegawai[headerRowIndex]) {
                    const headerRow = rowsPegawai[headerRowIndex];
                    let foundNama = -1, foundJabatan = -1, foundStatus = -1, foundKategori = -1, foundAktif = -1;

                    headerRow.forEach((h, idx) => {
                        let upper = (h || "").toUpperCase().trim();
                        if (!upper) return;

                        // 1. Nama Lengkap: Utamakan "NAMA LENGKAP", hindari "NAMA TANPA GELAR" atau "NAMA JABATAN"
                        if (upper === "NAMA LENGKAP" || upper.includes("NAMA LENGKAP")) {
                            foundNama = idx;
                        } else if (foundNama === -1 && upper.includes("NAMA") && !upper.includes("GELAR") && !upper.includes("JABATAN") && !upper.includes("UNIT")) {
                            foundNama = idx;
                        }

                        // 2. Jabatan: Utamakan "SIMPATIK" atau "JABATAN (SIMPATIK)", hindari "KATEGORI JABATAN"
                        if (upper.includes("SIMPATIK")) {
                            foundJabatan = idx;
                        } else if (foundJabatan === -1 && upper.includes("JABATAN") && !upper.includes("KATEGORI") && !upper.includes("JENIS")) {
                            foundJabatan = idx;
                        }

                        // 3. Status Kepegawaian (PNS/PPPK): Hindari status aktif atau pernikahan
                        if (upper.includes("STATUS KEPEGAWAIAN") || upper === "STATUS PEGAWAI") {
                            foundStatus = idx;
                        } else if (foundStatus === -1 && upper.includes("STATUS") && !upper.includes("AKTIF") && !upper.includes("PERNIKAHAN")) {
                            foundStatus = idx;
                        }

                        // 4. Kategori Jabatan (JFT/JFU/Struktural)
                        if (upper.includes("KATEGORI JABATAN") || upper.includes("JENIS JABATAN") || upper === "KATEGORI") {
                            foundKategori = idx;
                        }

                        // 5. Status Aktif
                        if (upper === "AKTIF" || upper === "STATUS AKTIF" || upper.startsWith("AKTIF")) {
                            foundAktif = idx;
                        }
                    });

                    // Terapkan hasil pencarian hanya jika valid (>= 0), jika tidak gunakan fallback aman
                    if (foundNama !== -1) colNama = foundNama;
                    if (foundJabatan !== -1) colJabatan = foundJabatan;
                    if (foundStatus !== -1) colStatus = foundStatus;
                    if (foundKategori !== -1) colKategori = foundKategori;
                    if (foundAktif !== -1) colAktif = foundAktif;
                }

                const startRow = headerRowIndex !== -1 ? headerRowIndex + 1 : 1;
                for (let i = startRow; i < rowsPegawai.length; i++) {
                    let row = rowsPegawai[i];
                    if (row && row.length > Math.max(colNama, colJabatan)) {
                        let nama = (row[colNama] || "").trim();
                        let jabatan = (row[colJabatan] || "").trim();
                        let status = (row[colStatus] || "").trim().toUpperCase();
                        let kategori = (row[colKategori] || "").trim();
                        let aktif = (row[colAktif] || "").trim().toLowerCase();

                        // Lewati header atau baris kosong
                        if (nama && !nama.toLowerCase().includes("nama lengkap") && !nama.toLowerCase().includes("bbpsdm") && !nama.toLowerCase().includes("bblsdm") && !nama.toLowerCase().includes("komdigi")) {
                            if (aktif && !aktif.includes("aktif")) continue;

                            if (status.includes("PNS")) komposisi['PNS']++;
                            if (status.includes("PPPK") || status.includes("P3K")) komposisi['PPPK']++;

                            if (kategori.includes("JFT")) komposisi['JFT']++;
                            if (kategori.includes("JFU")) komposisi['JFU']++;
                            if (kategori.toLowerCase().includes("struktural")) komposisi['Struktural']++;

                            if (jabatan && jabatan !== "-" && jabatan !== "0") {
                                if (!jabatanCount[jabatan]) jabatanCount[jabatan] = 0;
                                jabatanCount[jabatan]++;
                            }
                        }
                    }
                }
                pegawaiData = komposisi;
                jabatanData = jabatanCount;
            }
        }

        renderCharts();
    } catch (e) {
        console.error("Gagal memuat Stats:", e);
    }
}

function renderCharts() {
    // 1. Render Bangkom
    const containerBangkom = document.getElementById('bangkom-container');
    if (containerBangkom) {
        let total = bangkomData.reached + bangkomData.notReached;
        let pct = total > 0 ? Math.round((bangkomData.reached / total) * 100) : 0;

        containerBangkom.innerHTML = `
            <div class="stat-text-box">
                <div class="stat-big-number">${pct}%</div>
                <div class="stat-progress-bar-container">
                    <div class="stat-progress-bar" style="width: ${pct}%;"></div>
                </div>
                <div class="stat-label">${bangkomData.reached} DARI ${total} PEGAWAI MEMENUHI SYARAT</div>
            </div>
        `;
    }

    // 2. Render Kategori Jabatan (Clean High-Contrast Typography)
    const containerKomposisi = document.getElementById('komposisi-container');
    if (containerKomposisi) {
        containerKomposisi.innerHTML = `
            <div class="stat-kategori-container">
                <div class="stat-kategori-item" style="flex: 1 1 42%;">
                    <div class="stat-kategori-num" style="color: #ff4d4f;">${pegawaiData.PNS || 0}</div>
                    <div class="stat-kategori-label">PNS</div>
                </div>
                <div class="stat-kategori-item" style="flex: 1 1 42%;">
                    <div class="stat-kategori-num" style="color: #00d4ff;">${pegawaiData.PPPK || 0}</div>
                    <div class="stat-kategori-label">PPPK</div>
                </div>
                <div style="width: 100%; height: 0;"></div>
                <div class="stat-kategori-item" style="flex: 1 1 27%;">
                    <div class="stat-kategori-num-small" style="color: #ffffff;">${pegawaiData.JFT || 0}</div>
                    <div class="stat-kategori-label">JFT</div>
                </div>
                <div class="stat-kategori-item" style="flex: 1 1 27%;">
                    <div class="stat-kategori-num-small" style="color: #ffffff;">${pegawaiData.JFU || 0}</div>
                    <div class="stat-kategori-label">JFU</div>
                </div>
                <div class="stat-kategori-item" style="flex: 1 1 27%;">
                    <div class="stat-kategori-num-small" style="color: #52c41a;">${pegawaiData.Struktural || 0}</div>
                    <div class="stat-kategori-label">STRUKTURAL</div>
                </div>
            </div>
        `;
    }

    // 3. Render Distribusi Jabatan
    const containerJabatan = document.getElementById('jabatan-container');
    if (containerJabatan) {
        let sortedJabatan = Object.keys(jabatanData).sort((a, b) => jabatanData[b] - jabatanData[a]);

        let html = '<div class="stat-jabatan-grid">';
        sortedJabatan.forEach(jab => {
            html += `
                <div class="stat-jabatan-pill">
                    <span>${jab}</span>
                    <span class="stat-jabatan-count">${jabatanData[jab]}</span>
                </div>
            `;
        });
        html += '</div>';

        if (sortedJabatan.length === 0) {
            html = '<div class="card-empty">Data tidak tersedia</div>';
        }

        containerJabatan.innerHTML = html;
    }
}

// ==========================================
// AUTO-SCROLLER LOGIC (Publikasi & Distribusi Jabatan)
// ==========================================
function initAutoScrollers() {
    // 1. Auto-scroller untuk Kuis/Caption Publikasi Instagram
    let pubScrollPos = 0;
    let pubScrollDir = 1;
    let pubPauseTimer = 100;

    // 2. Auto-scroller untuk Distribusi Jabatan
    let jabScrollPos = 0;
    let jabScrollDir = 1;
    let jabPauseTimer = 100;

    function scrollLoop() {
        // A. Scroll Caption Publikasi
        const viewPub = document.getElementById('view-publication');
        const capEl = document.getElementById('pub-caption');
        if (viewPub && viewPub.classList.contains('active') && capEl) {
            const maxScrollPub = capEl.scrollHeight - capEl.clientHeight;
            if (maxScrollPub > 10) {
                if (pubPauseTimer > 0) {
                    pubPauseTimer--;
                } else {
                    pubScrollPos += 0.5 * pubScrollDir;
                    if (pubScrollPos >= maxScrollPub) {
                        pubScrollPos = maxScrollPub;
                        pubScrollDir = -1;
                        pubPauseTimer = 150; // Jeda 2.5 detik di bawah
                    } else if (pubScrollPos <= 0) {
                        pubScrollPos = 0;
                        pubScrollDir = 1;
                        pubPauseTimer = 120; // Jeda 2 detik di atas
                    }
                    capEl.scrollTop = pubScrollPos;
                }
            }
        } else {
            pubScrollPos = 0;
            pubScrollDir = 1;
            pubPauseTimer = 80;
            if (capEl) capEl.scrollTop = 0;
        }

        // B. Scroll Distribusi Jabatan
        const viewStats = document.getElementById('view-stats');
        const jabEl = document.getElementById('jabatan-container');
        if (viewStats && viewStats.classList.contains('active') && jabEl) {
            const maxScrollJab = jabEl.scrollHeight - jabEl.clientHeight;
            if (maxScrollJab > 10) {
                if (jabPauseTimer > 0) {
                    jabPauseTimer--;
                } else {
                    jabScrollPos += 0.5 * jabScrollDir;
                    if (jabScrollPos >= maxScrollJab) {
                        jabScrollPos = maxScrollJab;
                        jabScrollDir = -1;
                        jabPauseTimer = 150; // Jeda di bawah
                    } else if (jabScrollPos <= 0) {
                        jabScrollPos = 0;
                        jabScrollDir = 1;
                        jabPauseTimer = 120; // Jeda di atas
                    }
                    jabEl.scrollTop = jabScrollPos;
                }
            }
        } else {
            jabScrollPos = 0;
            jabScrollDir = 1;
            jabPauseTimer = 80;
            if (jabEl) jabEl.scrollTop = 0;
        }

        requestAnimationFrame(scrollLoop);
    }
    requestAnimationFrame(scrollLoop);
}

// ==========================================
// HYBRID ROTATION & PDF LOGIC
// ==========================================
async function loadPDFs() {
    try {
        const response = await fetch("proxy.php?action=pdfs&t=" + Date.now());
        if (!response.ok) throw new Error("Gagal mengambil daftar PDF dari Google Drive");
        const data = await response.json();

        if (data.files && data.files.length > 0) {
            const uniqueFiles = [];
            const seenNames = new Set();

            data.files.forEach(file => {
                const cleanName = file.name.replace('.pdf', '').replace(/_/g, ' ').trim();

                if (!seenNames.has(cleanName)) {
                    seenNames.add(cleanName);
                    let thumbUrl = '';
                    let highResUrl = '';
                    if (file.hasThumbnail && file.thumbnailLink) {
                        thumbUrl = file.thumbnailLink.replace(/=s\d+.*$/, '=s800');
                        highResUrl = file.thumbnailLink.replace(/=s\d+.*$/, '=w2560');
                    }
                    uniqueFiles.push({
                        id: file.id,
                        name: cleanName,
                        embedUrl: `https://drive.google.com/file/d/${file.id}/preview`,
                        thumbnail: thumbUrl,
                        highRes: highResUrl
                    });
                }
            });

            pdfList = uniqueFiles;
            buildGridMenu();
        }
    } catch (error) {
        console.error('Failed to load PDFs:', error);
    } finally {
        const navPanel = document.getElementById('nav-panel');
        if (navPanel) navPanel.style.display = 'flex';
        startRotationCycle();
    }
}

function updateUI() {
    const countdownEl = document.getElementById('countdownTimer');
    if (countdownEl) countdownEl.textContent = timeLeft;

    const fileCounterEl = document.getElementById('fileCounter');
    if (!fileCounterEl) return;

    if (currentState === 'AGENDA') {
        fileCounterEl.textContent = 'Agenda';
        fileCounterEl.title = 'Agenda Kegiatan';
    } else if (currentState === 'PDF') {
        const total = pdfList.length || 0;
        fileCounterEl.textContent = total > 0 ? `Dasbor ${currentPdfIndex + 1}/${total}` : 'Dasbor';
        fileCounterEl.title = total > 0 ? `Dasbor ${currentPdfIndex + 1}/${total}` : 'Dasbor';
    } else if (currentState === 'PUBLICATION') {
        const total = pubList.length || 0;
        fileCounterEl.textContent = total > 0 ? `Info ${currentPubIndex + 1}/${total}` : 'Info';
        fileCounterEl.title = 'Publikasi / Info';
    } else if (currentState === 'STATS') {
        fileCounterEl.textContent = 'Kepeg..';
        fileCounterEl.title = 'Kepegawaian';
    } else {
        fileCounterEl.textContent = 'Top 5';
        fileCounterEl.title = 'Top 5 Morning Person';
    }

    // Tampilkan mini bar zoom HANYA saat berada di menu Dashboard PDF (space tetap terjaga agar menu tidak bergeser)
    const zoomPanel = document.getElementById('zoom-panel');
    if (zoomPanel) {
        if (currentState === 'PDF') {
            zoomPanel.style.visibility = 'visible';
            zoomPanel.style.opacity = '1';
            zoomPanel.style.pointerEvents = 'auto';
        } else {
            zoomPanel.style.visibility = 'hidden';
            zoomPanel.style.opacity = '0';
            zoomPanel.style.pointerEvents = 'none';
        }
    }
}

function toggleDisplay() {
    const viewAgenda = document.getElementById('view-agenda');
    const viewPdf = document.getElementById('view-pdf');
    const viewPub = document.getElementById('view-publication');
    const viewStats = document.getElementById('view-stats');
    const viewMorning = document.getElementById('view-morning');

    if (viewAgenda) viewAgenda.classList.remove('active');
    if (viewPdf) viewPdf.classList.remove('active');
    if (viewPub) viewPub.classList.remove('active');
    if (viewStats) viewStats.classList.remove('active');
    if (viewMorning) viewMorning.classList.remove('active');

    // Transisi Siklus:
    // AGENDA -> PDF -> (PUBLIKASI jika ada postingan <= 7 hari) -> STATS -> (MORNING jika ada absensi) -> AGENDA
    if (currentState === 'AGENDA') {
        if (pdfList.length > 0) {
            currentPdfIndex = (currentPdfIndex + 1) % pdfList.length;
            renderPDF(currentPdfIndex);
            if (viewPdf) viewPdf.classList.add('active');
            currentState = 'PDF';
        } else if (pubList.length > 0) {
            currentPubIndex = (currentPubIndex + 1) % pubList.length;
            renderPublication(currentPubIndex);
            if (viewPub) viewPub.classList.add('active');
            currentState = 'PUBLICATION';
        } else if (viewStats) {
            viewStats.classList.add('active');
            currentState = 'STATS';
        } else if (morningList.length > 0) {
            if (viewMorning) viewMorning.classList.add('active');
            currentState = 'MORNING';
        } else {
            if (viewAgenda) viewAgenda.classList.add('active');
            currentState = 'AGENDA';
        }
    } else if (currentState === 'PDF') {
        if (pubList.length > 0) {
            currentPubIndex = (currentPubIndex + 1) % pubList.length;
            renderPublication(currentPubIndex);
            if (viewPub) viewPub.classList.add('active');
            currentState = 'PUBLICATION';
        } else if (viewStats) {
            viewStats.classList.add('active');
            currentState = 'STATS';
        } else if (morningList.length > 0) {
            if (viewMorning) viewMorning.classList.add('active');
            currentState = 'MORNING';
        } else {
            if (viewAgenda) viewAgenda.classList.add('active');
            currentState = 'AGENDA';
        }
    } else if (currentState === 'PUBLICATION') {
        if (viewStats) {
            viewStats.classList.add('active');
            currentState = 'STATS';
        } else if (morningList.length > 0) {
            if (viewMorning) viewMorning.classList.add('active');
            currentState = 'MORNING';
        } else {
            if (viewAgenda) viewAgenda.classList.add('active');
            currentState = 'AGENDA';
        }
    } else if (currentState === 'STATS') {
        if (morningList.length > 0) {
            if (viewMorning) viewMorning.classList.add('active');
            currentState = 'MORNING';
        } else {
            if (viewAgenda) viewAgenda.classList.add('active');
            currentState = 'AGENDA';
        }
    } else { // currentState === 'MORNING' or default
        if (viewAgenda) viewAgenda.classList.add('active');
        currentState = 'AGENDA';
    }

    timeLeft = config.duration;
    updateUI();
}

function renderPDFIframe(wrapper, pdfData) {
    wrapper.innerHTML = '';
    const iframe = document.createElement('iframe');
    iframe.className = 'pdf-frame';
    iframe.src = pdfData.embedUrl + '?embedded=true&chrome=false';
    iframe.style.width = '100%';
    iframe.style.height = 'calc(100% + 60px)';
    iframe.style.marginBottom = '-60px';
    iframe.style.display = 'block';
    iframe.style.transformOrigin = 'top center';
    iframe.style.transform = `scale(${currentZoom})`;
    wrapper.appendChild(iframe);
}

function renderPDF(index) {
    const wrapper = document.getElementById('pdfWrapper');
    if (!wrapper || pdfList.length === 0) return;

    if (index < 0 || index >= pdfList.length) index = 0;
    currentPdfIndex = index;
    const pdfData = pdfList[index];
    if (!pdfData) return;

    const storageKey = 'zoom_' + pdfData.name;
    currentZoom = parseFloat(localStorage.getItem(storageKey)) || 1.0;

    wrapper.innerHTML = '';

    // Workaround for HD Quality on TV without hardware strain:
    // When high-resolution rendered image (2560px 2K) is available from Drive,
    // render it via native <img>. This completely eliminates iframe blurriness,
    // avoids heavy iframe browser DOM overhead on low-spec TVs, and ensures
    // zooming in scales real high-res pixels instead of low-DPI textures.
    if (pdfData.highRes) {
        const img = document.createElement('img');
        img.className = 'pdf-frame pdf-hd-view';
        img.src = pdfData.highRes;
        img.alt = pdfData.name;
        img.style.transformOrigin = 'top center';
        img.style.transform = `scale(${currentZoom})`;
        img.style.transition = 'transform 0.2s ease-out';
        img.onerror = function () {
            console.warn('High-res image load failed, falling back to iframe for:', pdfData.name);
            renderPDFIframe(wrapper, pdfData);
        };
        wrapper.appendChild(img);
    } else {
        renderPDFIframe(wrapper, pdfData);
    }
}

function renderPublication(index) {
    if (pubList.length === 0) return;
    if (index < 0 || index >= pubList.length) index = 0;
    const pubData = pubList[index];
    if (!pubData) return;

    const imgEl = document.getElementById('pub-image');
    const capEl = document.getElementById('pub-caption');
    if (imgEl) imgEl.src = pubData.image;
    if (capEl) {
        capEl.innerText = pubData.caption;
        capEl.scrollTop = 0; // Reset scroll ke atas
    }
}

// Zoom Functions with Memory
function zoomIn() {
    if (currentState !== 'PDF') return;
    currentZoom = Math.min(2.0, Math.round((currentZoom + 0.05) * 100) / 100);
    applyZoom();
    saveZoom();
}

function zoomOut() {
    if (currentState !== 'PDF') return;
    currentZoom = Math.max(0.6, Math.round((currentZoom - 0.05) * 100) / 100);
    applyZoom();
    saveZoom();
}

function applyZoom() {
    const wrapper = document.getElementById('pdfWrapper');
    if (!wrapper) return;
    const target = wrapper.querySelector('.pdf-frame');
    if (target) {
        target.style.transformOrigin = 'top center';
        target.style.transform = `scale(${currentZoom})`;
    }
}

function saveZoom() {
    if (currentPdfIndex >= 0 && currentPdfIndex < pdfList.length) {
        const pdfData = pdfList[currentPdfIndex];
        if (pdfData) {
            const storageKey = 'zoom_' + pdfData.name;
            localStorage.setItem(storageKey, currentZoom);
        }
    }
}

// Setup Timer & Pause Control
function startRotationCycle() {
    if (rotationIntervalId) clearInterval(rotationIntervalId);
    updateUI();

    rotationIntervalId = setInterval(() => {
        if (!isPaused) {
            timeLeft--;
            if (timeLeft <= 0) {
                toggleDisplay();
            } else {
                updateUI();
            }
        }
    }, 1000);
}

function togglePause() {
    isPaused = !isPaused;
    const container = document.getElementById('timerContainer');
    const icon = document.getElementById('timerIcon');

    if (isPaused) {
        if (icon) icon.textContent = '▶';
        if (container) {
            container.classList.add('is-paused');
            container.title = 'Lanjutkan Waktu';
        }
    } else {
        if (icon) icon.textContent = '⏸';
        if (container) {
            container.classList.remove('is-paused');
            container.title = 'Jeda Waktu';
        }
    }
}

function forceNext() {
    timeLeft = 0;
    toggleDisplay();
}

function forcePrev() {
    const viewAgenda = document.getElementById('view-agenda');
    const viewPdf = document.getElementById('view-pdf');
    const viewPub = document.getElementById('view-publication');
    const viewStats = document.getElementById('view-stats');
    const viewMorning = document.getElementById('view-morning');

    if (viewAgenda) viewAgenda.classList.remove('active');
    if (viewPdf) viewPdf.classList.remove('active');
    if (viewPub) viewPub.classList.remove('active');
    if (viewStats) viewStats.classList.remove('active');
    if (viewMorning) viewMorning.classList.remove('active');

    if (currentState === 'AGENDA') {
        if (morningList.length > 0) {
            if (viewMorning) viewMorning.classList.add('active');
            currentState = 'MORNING';
        } else if (viewStats) {
            viewStats.classList.add('active');
            currentState = 'STATS';
        } else if (pubList.length > 0) {
            if (currentPubIndex < 0) currentPubIndex = pubList.length - 1;
            renderPublication(currentPubIndex);
            if (viewPub) viewPub.classList.add('active');
            currentState = 'PUBLICATION';
        } else if (pdfList.length > 0) {
            if (currentPdfIndex < 0) currentPdfIndex = pdfList.length - 1;
            renderPDF(currentPdfIndex);
            if (viewPdf) viewPdf.classList.add('active');
            currentState = 'PDF';
        } else {
            if (viewAgenda) viewAgenda.classList.add('active');
            currentState = 'AGENDA';
        }
    } else if (currentState === 'MORNING') {
        if (viewStats) {
            viewStats.classList.add('active');
            currentState = 'STATS';
        } else if (pubList.length > 0) {
            renderPublication(currentPubIndex);
            if (viewPub) viewPub.classList.add('active');
            currentState = 'PUBLICATION';
        } else if (pdfList.length > 0) {
            renderPDF(currentPdfIndex);
            if (viewPdf) viewPdf.classList.add('active');
            currentState = 'PDF';
        } else {
            if (viewAgenda) viewAgenda.classList.add('active');
            currentState = 'AGENDA';
        }
    } else if (currentState === 'STATS') {
        if (pubList.length > 0) {
            renderPublication(currentPubIndex);
            if (viewPub) viewPub.classList.add('active');
            currentState = 'PUBLICATION';
        } else if (pdfList.length > 0) {
            renderPDF(currentPdfIndex);
            if (viewPdf) viewPdf.classList.add('active');
            currentState = 'PDF';
        } else {
            if (viewAgenda) viewAgenda.classList.add('active');
            currentState = 'AGENDA';
        }
    } else if (currentState === 'PUBLICATION') {
        if (pdfList.length > 0) {
            currentPdfIndex = (currentPdfIndex - 1 + pdfList.length) % pdfList.length;
            renderPDF(currentPdfIndex);
            if (viewPdf) viewPdf.classList.add('active');
            currentState = 'PDF';
        } else {
            if (viewAgenda) viewAgenda.classList.add('active');
            currentState = 'AGENDA';
        }
    } else if (currentState === 'PDF') {
        if (viewAgenda) viewAgenda.classList.add('active');
        currentState = 'AGENDA';
    } else {
        if (viewAgenda) viewAgenda.classList.add('active');
        currentState = 'AGENDA';
    }

    timeLeft = config.duration;
    updateUI();
}

// ==========================================
// GRID MENU LOGIC
// ==========================================
function toggleGridMenu() {
    const grid = document.getElementById('gridMenu');
    if (grid) grid.classList.toggle('active');
}

function buildGridMenu() {
    const container = document.getElementById('gridContainer');
    if (!container) return;
    container.innerHTML = '';

    pdfList.forEach((pdf, index) => {
        const item = document.createElement('div');
        item.className = 'grid-item';
        item.onclick = () => jumpToPdfFromGrid(index);

        const imgHTML = pdf.thumbnail
            ? `<img src="${pdf.thumbnail}" class="grid-img" alt="Preview" onerror="this.onerror=null;this.parentNode.innerHTML='<div class=\'grid-img\' style=\'display:flex;align-items:center;justify-content:center;color:#666;\'>No Preview</div>';">`
            : `<div class="grid-img" style="display:flex;align-items:center;justify-content:center;color:#666;">No Preview</div>`;

        item.innerHTML = `
            ${imgHTML}
            <div class="grid-title">${pdf.name}</div>
        `;
        container.appendChild(item);
    });
}

function jumpToPdfFromGrid(index) {
    if (pdfList.length === 0) return;
    currentPdfIndex = index;
    renderPDF(currentPdfIndex);

    const viewAgenda = document.getElementById('view-agenda');
    const viewPdf = document.getElementById('view-pdf');
    if (viewAgenda) viewAgenda.classList.remove('active');
    if (viewPdf) viewPdf.classList.add('active');
    currentState = 'PDF';

    timeLeft = config.duration;
    updateUI();
    toggleGridMenu();
}

// ==========================================
// FULLSCREEN LOGIC
// ==========================================
function toggleFullScreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(err => {
            console.log(`Error attempting to enable full-screen mode: ${err.message}`);
        });
    } else {
        if (document.exitFullscreen) {
            document.exitFullscreen();
        }
    }
}

// ==========================================
// KEYBOARD & REMOTE CONTROL SUPPORT
// ==========================================
window.addEventListener('keydown', function (e) {
    switch (e.key) {
        case 'ArrowRight':
        case 'PageDown':
            forceNext();
            break;
        case 'ArrowLeft':
        case 'PageUp':
            forcePrev();
            break;
        case ' ':
            togglePause();
            e.preventDefault();
            break;
        case 'f':
        case 'F':
            toggleFullScreen();
            break;
        case 'Escape':
            const grid = document.getElementById('gridMenu');
            if (grid && grid.classList.contains('active')) {
                toggleGridMenu();
            }
            break;
    }
});

// ==========================================
// INITIALIZATION & AUTO-REFRESH
// ==========================================
setInterval(renderAllCards, 8000);
setInterval(updateClock, 1000);
setInterval(fetchAgenda, 60000);
setInterval(fetchPublications, 300000);
setInterval(fetchMorningPerson, 300000);
setInterval(fetchStatsData, 300000);
setInterval(fetchWeather, 600000);
setInterval(fetchSettings, 600000);

// Inisialisasi awal
updateClock();
fetchAppConfig().then(() => {
    restoreLeaderStatus();
    fetchAgenda();
    fetchWeather();
    fetchSettings();
    fetchPublications();
    fetchMorningPerson();
    if (config.mode !== 'lite') fetchStatsData();
    loadPDFs();
    initAutoScrollers();
});

// Auto-start jika parameter autoreload aktif
const urlParams = new URLSearchParams(window.location.search);
if (urlParams.get('autoreload') === 'true') {
    setTimeout(() => {
        startDS();
    }, 2000);
}

// Auto-Sync tiap jam 13:05 WITA (Waktu Makassar) secara background (AJAX)
// Mencegah browser keluar dari Fullscreen akibat hard-reload halaman
setInterval(function () {
    const p = getMakassarParts(getServerNow());
    if (p.hours === 13 && p.minutes === 5 && p.seconds === 0) {
        console.log("Jadwal update 13:05 WITA tercapai. Memperbarui seluruh data tanpa reload...");
        manualSync();
    }
}, 1000);
