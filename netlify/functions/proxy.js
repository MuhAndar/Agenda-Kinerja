const DEFAULT_CONFIG = {
    sheetURL: process.env.SHEET_URL || "https://docs.google.com/spreadsheets/d/e/2PACX-1vT6qQu61RKy_C2aemS-RSu7U2K4OuLK0cuepfw0rQZHP9P0g0ExQz6XS7kWdEd55dAHTykvxxwbcqis/pub?gid=1644304452&single=true&output=csv",
    settingsURL: process.env.SETTINGS_URL || "https://docs.google.com/spreadsheets/d/e/2PACX-1vT6qQu61RKy_C2aemS-RSu7U2K4OuLK0cuepfw0rQZHP9P0g0ExQz6XS7kWdEd55dAHTykvxxwbcqis/pub?gid=1847754061&single=true&output=csv",
    pubSheetURL: process.env.PUB_SHEET_URL || "https://docs.google.com/spreadsheets/d/e/2PACX-1vTJJC8iQ4RoVOqXkHoiybiblk_WI-Wopqckp93eciFR_zxmCUkXe4_Y24yRTkbj77Nu_g1b-hon9RQe/pub?output=csv",
    appsScriptURL: process.env.APPS_SCRIPT_URL || "https://script.google.com/macros/s/AKfycbz1usCvzsI4eKM6ewSD9nqyivzfko1l9821G1ev3_12bWfQKm5e30KzYHoo2gnuMpEi/exec",
    morningURL: process.env.MORNING_URL || "https://docs.google.com/spreadsheets/d/e/2PACX-1vQ1qPsFGuHYy_TND56W7JHF5YCDzwnyxCbvhH-7OqBh_T8WYK7y6d7iQWJqI6WlePJWVEMlJ-lmBlSI/pub?output=csv",
    pegawaiURL: process.env.PEGAWAI_URL || "https://docs.google.com/spreadsheets/d/18exJVX7_t_zpZyzMM-2cMCrE58yaGXrJBYC7tPwzZZw/export?format=csv&gid=1038804885",
    bangkomURL: process.env.BANGKOM_URL || "https://bblsdmkomdigimks.id/agenda/proxy.php?action=bangkom",
    weatherKey: process.env.WEATHER_KEY || "409e661252f865db1288a244302f2f83",
    city: process.env.CITY || "Makassar",
    folderID: process.env.FOLDER_ID || "1vDGd9QcjKDzlYFCMFs3lnWrwi78jOHXy",
    apiKey: process.env.GOOGLE_API_KEY || "AIzaSyC236Azve_pP0nNUo9FJfjJigUdWGUiOyk",
    duration: Number(process.env.DURATION || 30),
    mode: process.env.APP_MODE || "full"
};

const CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST"
};

async function fetchUpstream(url) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    try {
        const res = await fetch(url, {
            headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
            redirect: "follow",
            signal: controller.signal
        });
        return await res.text();
    } finally {
        clearTimeout(timeoutId);
    }
}

function respond(statusCode, contentType, body, extraHeaders = {}) {
    return {
        statusCode,
        headers: {
            ...CORS_HEADERS,
            "Content-Type": contentType,
            ...extraHeaders
        },
        body
    };
}

exports.handler = async function (event) {
    const params = event.queryStringParameters || {};
    const action = params.action || "";
    const ts = Math.floor(Date.now() / 1000);

    try {
        switch (action) {
            case "agenda":
                return respond(200, "text/csv; charset=utf-8", await fetchUpstream(`${DEFAULT_CONFIG.sheetURL}&t=${ts}`));

            case "settings":
                return respond(200, "text/csv; charset=utf-8", await fetchUpstream(`${DEFAULT_CONFIG.settingsURL}&t=${ts}`));

            case "publications":
                return respond(200, "text/csv; charset=utf-8", await fetchUpstream(`${DEFAULT_CONFIG.pubSheetURL}&t=${ts}`));

            case "morning":
                return respond(200, "text/csv; charset=utf-8", await fetchUpstream(`${DEFAULT_CONFIG.morningURL}&t=${ts}`));

            case "pegawai":
                return respond(200, "text/csv; charset=utf-8", await fetchUpstream(DEFAULT_CONFIG.pegawaiURL));

            case "bangkom":
                return respond(200, "text/csv; charset=utf-8", await fetchUpstream(DEFAULT_CONFIG.bangkomURL));

            case "weather": {
                const wUrl = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(DEFAULT_CONFIG.city)}&units=metric&lang=id&appid=${DEFAULT_CONFIG.weatherKey}`;
                return respond(200, "application/json; charset=utf-8", await fetchUpstream(wUrl));
            }

            case "pdfs": {
                const query = `'${DEFAULT_CONFIG.folderID}' in parents and mimeType='application/pdf' and trashed=false`;
                const driveUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&orderBy=createdTime%20desc&key=${DEFAULT_CONFIG.apiKey}&fields=files(id,name,hasThumbnail,thumbnailLink)`;
                return respond(200, "application/json; charset=utf-8", await fetchUpstream(driveUrl));
            }

            case "status": {
                const statusVal = params.status || "ADA";
                const sUrl = `${DEFAULT_CONFIG.appsScriptURL}?status=${encodeURIComponent(statusVal)}`;
                return respond(200, "text/plain; charset=utf-8", await fetchUpstream(sUrl));
            }

            case "config":
                return respond(
                    200,
                    "application/json; charset=utf-8",
                    JSON.stringify({
                        city: DEFAULT_CONFIG.city,
                        duration: DEFAULT_CONFIG.duration,
                        mode: DEFAULT_CONFIG.mode,
                        serverTimeMs: Date.now()
                    }),
                    { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" }
                );

            default:
                return respond(400, "application/json; charset=utf-8", JSON.stringify({ error: "Invalid action" }));
        }
    } catch (err) {
        return respond(502, "application/json; charset=utf-8", JSON.stringify({ error: err.message }));
    }
};
