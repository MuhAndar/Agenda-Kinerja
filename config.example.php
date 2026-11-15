<?php
/**
 * Konfigurasi Lokal Executive Digital Signage
 * 
 * Salin file ini menjadi config.php pada masing-masing server:
 *   cp config.example.php config.php
 * 
 * File config.php diabaikan oleh Git (.gitignore), sehingga pengaturan
 * pada masing-masing server tidak akan tertimpa saat melakukan `git pull`.
 */
return [
    // Mode Tampilan:
    // 'full' -> Dashboard Eksekutif (Agenda, PDF, Publikasi, Kepegawaian/Bangkom, Status Pimpinan)
    // 'lite' -> Dashboard Basement/Informasi (Agenda, PDF, Publikasi, Morning Person - tanpa stats & status pimpinan)
    'mode' => 'full',

    // Kota untuk widget cuaca (OpenWeatherMap)
    'city' => 'Makassar',

    // Durasi per slide (detik)
    'duration' => 30,

    // Google Spreadsheet & Drive URLs (Opsional: override jika menggunakan sheet terpisah)
    // 'sheetURL'      => '...',
    // 'settingsURL'   => '...',
    // 'pubSheetURL'   => '...',
    // 'appsScriptURL' => '...',
    // 'morningURL'    => '...',
    // 'pegawaiURL'    => '...',
    // 'bangkomURL'    => '...',
    // 'folderID'      => '...',
    // 'apiKey'        => '...',
    // 'weatherKey'    => '...'
];
