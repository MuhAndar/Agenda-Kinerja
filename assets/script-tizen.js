// CONFIGURATION
var config = {
  sheetURL: "https://docs.google.com/spreadsheets/d/e/2PACX-1vT6qQu61RKy_C2aemS-RSu7U2K4OuLK0cuepfw0rQZHP9P0g0ExQz6XS7kWdEd55dAHTykvxxwbcqis/pub?gid=1644304452&single=true&output=csv",
  settingsURL: "https://docs.google.com/spreadsheets/d/e/2PACX-1vT6qQu61RKy_C2aemS-RSu7U2K4OuLK0cuepfw0rQZHP9P0g0ExQz6XS7kWdEd55dAHTykvxxwbcqis/pub?gid=1847754061&single=true&output=csv",
  appsScriptURL: "https://script.google.com/macros/s/AKfycbyvDFWfdLZoVpg5keWICd1k1PwnHT34kozYTZA7Ji4MGqgh_npHTJm1hxo38py2LYVQ/exec",
  weatherKey: "409e661252f865db1288a244302f2f83",
  city: "Makassar",
};

var dataAgenda = { hariIni: [], besok: [], mendatang: [] };
var currentIndex = { hariIni: 0, besok: 0, mendatang: 0 };

// Fungsi bantu untuk format tanggal YYYY-MM-DD
function getFormattedDate(date) {
  var d = new Date(date);
  var month = '' + (d.getMonth() + 1);
  var day = '' + d.getDate();
  var year = d.getFullYear();
  if (month.length < 2) month = '0' + month;
  if (day.length < 2) day = '0' + day;
  return [year, month, day].join('-');
}

function startDS() {
  document.getElementById("overlay").style.display = "none";
  var music = document.getElementById("bg-music");
  music.volume = 0.2;
  music.play();
  if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
}

function updateClock() {
  var now = new Date();
  document.getElementById("current-date").innerText = now.toLocaleDateString("id-ID", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  document.getElementById("current-time").innerText = now.toLocaleTimeString("id-ID", { hour12: false });
}

function fetchAgenda() {
  fetch(config.sheetURL + "&t=" + Date.now())
    .then(function(response) { return response.text(); })
    .then(function(csvData) {
      var rows = csvData.split("\n").map(function(r) { 
        return r.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/); 
      }).slice(1);

      var todayStr = getFormattedDate(new Date());
      var tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      var tomorrowStr = getFormattedDate(tomorrow);

      dataAgenda = { hariIni: [], besok: [], mendatang: [] };

      rows.forEach(function(cols) {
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
    })
    .catch(function(err) { console.log("Error Fetch:", err); });
}

function updateCard(containerId, list, type) {
  var container = document.getElementById(containerId);
  if (!container) return;

  if (list.length === 0) {
    container.innerHTML = "<div class='card-empty' style='opacity:0.3; font-style:italic;'>Tidak ada agenda</div>";
    return;
  }

  if (currentIndex[type] >= list.length) currentIndex[type] = 0;
  var item = list[currentIndex[type]];

  var waktu = (item[3] || "").replace(/"/g, "") + " - " + (item[4] || "").replace(/"/g, "");
  var judul = (item[5] || "").replace(/"/g, "");
  var pihak = (item[6] || "").replace(/"/g, "") || "Internal";
  var instansi = (item[7] || "").replace(/"/g, "");
  var lokasi = (item[8] || "").replace(/"/g, "");
  var typeClass = pihak.toLowerCase().indexOf("internal") !== -1 ? "internal" : "external";

  var infoTanggal = "";
  if (type === "mendatang" || item[1] !== item[2]) {
    var t1 = item[1].replace(/"/g, "");
    var t2 = item[2].replace(/"/g, "");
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

// Tambahkan Fetch Settings & Weather versi ES5
function fetchSettings() {
  fetch(config.settingsURL + "&t=" + Date.now())
    .then(function(res) { return res.text(); })
    .then(function(csv) {
      var rows = csv.split("\n").map(function(r) { return r.split(","); });
      var marquee = (rows[1] && rows[1][1]) ? rows[1][1].replace(/"/g, "").trim() : "";
      if (marquee) document.getElementById("footer-text").innerText = marquee;
    });
}

setInterval(renderAllCards, 8000);
setInterval(updateClock, 1000);
setInterval(fetchAgenda, 60000);
setInterval(fetchSettings, 60000);

updateClock(); fetchAgenda(); fetchSettings();