<?php
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST');

$action = isset($_GET['action']) ? $_GET['action'] : '';

// Configurations (SECURE: stored on server, never visible in client browser)
$config = [
    'sheetURL'      => "https://docs.google.com/spreadsheets/d/e/2PACX-1vT6qQu61RKy_C2aemS-RSu7U2K4OuLK0cuepfw0rQZHP9P0g0ExQz6XS7kWdEd55dAHTykvxxwbcqis/pub?gid=1644304452&single=true&output=csv",
    'settingsURL'   => "https://docs.google.com/spreadsheets/d/e/2PACX-1vT6qQu61RKy_C2aemS-RSu7U2K4OuLK0cuepfw0rQZHP9P0g0ExQz6XS7kWdEd55dAHTykvxxwbcqis/pub?gid=1847754061&single=true&output=csv",
    'pubSheetURL'   => "https://docs.google.com/spreadsheets/d/e/2PACX-1vTJJC8iQ4RoVOqXkHoiybiblk_WI-Wopqckp93eciFR_zxmCUkXe4_Y24yRTkbj77Nu_g1b-hon9RQe/pub?output=csv",
    'appsScriptURL' => "https://script.google.com/macros/s/AKfycbz1usCvzsI4eKM6ewSD9nqyivzfko1l9821G1ev3_12bWfQKm5e30KzYHoo2gnuMpEi/exec",
    'morningURL'    => "https://docs.google.com/spreadsheets/d/e/2PACX-1vQ1qPsFGuHYy_TND56W7JHF5YCDzwnyxCbvhH-7OqBh_T8WYK7y6d7iQWJqI6WlePJWVEMlJ-lmBlSI/pub?output=csv",
    'pegawaiURL'    => "https://docs.google.com/spreadsheets/d/18exJVX7_t_zpZyzMM-2cMCrE58yaGXrJBYC7tPwzZZw/export?format=csv&gid=1038804885",
    'bangkomURL'    => "https://bblsdmkomdigimks.id/agenda/proxy.php?action=bangkom",
    'weatherKey'    => "409e661252f865db1288a244302f2f83",
    'city'          => "Makassar",
    'folderID'      => '1vDGd9QcjKDzlYFCMFs3lnWrwi78jOHXy',
    'apiKey'        => 'AIzaSyC236Azve_pP0nNUo9FJfjJigUdWGUiOyk',
    'mode'          => 'full'
];

if (file_exists(__DIR__ . '/config.php')) {
    $local = include __DIR__ . '/config.php';
    if (is_array($local)) {
        $config = array_merge($config, $local);
    }
}

function fetchUrl($url) {
    $ch = curl_init();
    curl_setopt($ch, CURLOPT_URL, $url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
    curl_setopt($ch, CURLOPT_USERAGENT, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($httpCode >= 200 && $httpCode < 400 && $response !== false) {
        return $response;
    }
    // Fallback using file_get_contents
    $opts = [
        "http" => [
            "method" => "GET",
            "header" => "User-Agent: Mozilla/5.0\r\n"
        ],
        "ssl" => [
            "verify_peer" => false,
            "verify_peer_name" => false,
        ]
    ];
    $context = stream_context_create($opts);
    return @file_get_contents($url, false, $context);
}

switch ($action) {
    case 'agenda':
        header('Content-Type: text/csv; charset=utf-8');
        echo fetchUrl($config['sheetURL'] . '&t=' . time());
        break;

    case 'settings':
        header('Content-Type: text/csv; charset=utf-8');
        echo fetchUrl($config['settingsURL'] . '&t=' . time());
        break;

    case 'publications':
        header('Content-Type: text/csv; charset=utf-8');
        echo fetchUrl($config['pubSheetURL'] . '&t=' . time());
        break;

    case 'morning':
        header('Content-Type: text/csv; charset=utf-8');
        echo fetchUrl($config['morningURL'] . '&t=' . time());
        break;

    case 'pegawai':
        header('Content-Type: text/csv; charset=utf-8');
        echo fetchUrl($config['pegawaiURL']);
        break;

    case 'bangkom':
        header('Content-Type: text/csv; charset=utf-8');
        echo fetchUrl($config['bangkomURL']);
        break;

    case 'weather':
        header('Content-Type: application/json; charset=utf-8');
        $wUrl = "https://api.openweathermap.org/data/2.5/weather?q=" . urlencode($config['city']) . "&units=metric&lang=id&appid=" . $config['weatherKey'];
        echo fetchUrl($wUrl);
        break;

    case 'pdfs':
        header('Content-Type: application/json; charset=utf-8');
        $query = "'{$config['folderID']}' in parents and mimeType='application/pdf' and trashed=false";
        $driveUrl = "https://www.googleapis.com/drive/v3/files?q=" . urlencode($query) . "&orderBy=createdTime%20desc&key={$config['apiKey']}&fields=files(id,name,hasThumbnail,thumbnailLink)";
        echo fetchUrl($driveUrl);
        break;

    case 'status':
        header('Content-Type: text/plain; charset=utf-8');
        $statusVal = isset($_GET['status']) ? $_GET['status'] : 'ADA';
        $sUrl = $config['appsScriptURL'] . "?status=" . urlencode($statusVal);
        echo fetchUrl($sUrl);
        break;

    case 'config':
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
        echo json_encode([
            'city'         => $config['city'] ?? 'Makassar',
            'duration'     => $config['duration'] ?? 30,
            'mode'         => $config['mode'] ?? 'full',
            'serverTimeMs' => (int) round(microtime(true) * 1000)
        ]);
        break;

    default:
        http_response_code(400);
        echo json_encode(['error' => 'Invalid action']);
        break;
}

