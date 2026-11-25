/**
 * Netlify Serverless Function: Proxy Backend for Executive Digital Signage
 * 
 * Replaces proxy.php when running on Netlify.
 * Reads configurations and API keys securely from Netlify Environment Variables.
 */

const CONFIG = {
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
    apiKey: process.env.API_KEY || "AIzaSyC236Azve_pP0nNUo9FJfjJigUdWGUiOyk",
    mode: process.env.MODE || "full",
    duration: process.env.DURATION ? parseInt(process.env.DURATION) : 30
};

async function fetchRemote(url, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    try {
        const response = await fetch(url, {
            ...options,
            signal: controller.signal,
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) NetlifyFunction/1.0",
                ...(options.headers || {})
            }
        });
        clearTimeout(timeout);
        const text = await response.text();
        return {
            status: response.status,
            body: text,
            contentType: response.headers.get("content-type") || "text/plain"
        };
    } catch (err) {
        clearTimeout(timeout);
        return {
            status: 502,
            body: JSON.stringify({ error: "Upstream request failed", detail: err.message }),
            contentType: "application/json"
        };
    }
}

exports.handler = async function (event) {
    const corsHeaders = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type"
    };

    if (event.httpMethod === "OPTIONS") {
        return {
            statusCode: 204,
            headers: corsHeaders,
            body: ""
        };
    }

    const action = (event.queryStringParameters && event.queryStringParameters.action) || "";

    switch (action) {
        case "agenda": {
            const url = `${CONFIG.sheetURL}&t=${Date.now()}`;
            const res = await fetchRemote(url);
            return {
                statusCode: res.status,
                headers: { ...corsHeaders, "Content-Type": "text/csv; charset=utf-8" },
                body: res.body
            };
        }

        case "settings": {
            const url = `${CONFIG.settingsURL}&t=${Date.now()}`;
            const res = await fetchRemote(url);
            return {
                statusCode: res.status,
                headers: { ...corsHeaders, "Content-Type": "text/csv; charset=utf-8" },
                body: res.body
            };
        }

        case "publications": {
            const url = `${CONFIG.pubSheetURL}&t=${Date.now()}`;
            const res = await fetchRemote(url);
            return {
                statusCode: res.status,
                headers: { ...corsHeaders, "Content-Type": "text/csv; charset=utf-8" },
                body: res.body
            };
        }

        case "morning": {
            const url = `${CONFIG.morningURL}&t=${Date.now()}`;
            const res = await fetchRemote(url);
            return {
                statusCode: res.status,
                headers: { ...corsHeaders, "Content-Type": "text/csv; charset=utf-8" },
                body: res.body
            };
        }

        case "pegawai": {
            const res = await fetchRemote(CONFIG.pegawaiURL);
            return {
                statusCode: res.status,
                headers: { ...corsHeaders, "Content-Type": "text/csv; charset=utf-8" },
                body: res.body
            };
        }

        case "bangkom": {
            const res = await fetchRemote(CONFIG.bangkomURL);
            return {
                statusCode: res.status,
                headers: { ...corsHeaders, "Content-Type": "text/csv; charset=utf-8" },
                body: res.body
            };
        }

        case "weather": {
            const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(CONFIG.city)}&units=metric&lang=id&appid=${CONFIG.weatherKey}`;
            const res = await fetchRemote(url);
            return {
                statusCode: res.status,
                headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
                body: res.body
            };
        }

        case "pdfs": {
            const query = `'${CONFIG.folderID}' in parents and mimeType='application/pdf' and trashed=false`;
            const driveUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&orderBy=createdTime%20desc&key=${CONFIG.apiKey}&fields=files(id,name,hasThumbnail,thumbnailLink)`;
            const res = await fetchRemote(driveUrl);
            return {
                statusCode: res.status,
                headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
                body: res.body
            };
        }

        case "status": {
            const statusVal = (event.queryStringParameters && event.queryStringParameters.status) || "ADA";
            const sUrl = `${CONFIG.appsScriptURL}?status=${encodeURIComponent(statusVal)}`;
            const res = await fetchRemote(sUrl);
            return {
                statusCode: res.status,
                headers: { ...corsHeaders, "Content-Type": "text/plain; charset=utf-8" },
                body: res.body
            };
        }

        case "config": {
            return {
                statusCode: 200,
                headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
                body: JSON.stringify({
                    city: CONFIG.city,
                    duration: CONFIG.duration,
                    mode: CONFIG.mode
                })
            };
        }

        default: {
            return {
                statusCode: 400,
                headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
                body: JSON.stringify({ error: "Invalid action" })
            };
        }
    }
};
