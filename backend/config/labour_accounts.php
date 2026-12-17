<?php

/*
|--------------------------------------------------------------------------
| SCM-to-Accounts (Sales) ID mapping for automatic labour bill posting
|--------------------------------------------------------------------------
|
| The two systems have independent ID spaces:
|
|  - labour: identity map. The SCM frontend stores the Accounts labour_infos
|    IDs directly (pulled from GET /api/get-labour-info-data), so SCM and
|    Accounts labour IDs are the same numbers.
|
|  - depot: SCM sectors vs Accounts sectors are matched by depot NAME.
|    The ID spaces differ (e.g. SCM 59 "Feed Mill-1 (Farm)" = Accounts 12).
|
|  - unit: Accounts labour contracts are all per kg (unit ID 1). Unmapped
|    SCM units fall back to default_unit_id.
|
| Maps may be overridden per environment via env vars (CSV of scmId:accountsId
| pairs) — no code change or image rebuild needed:
|
|    LABOUR_MAP_LABOUR="4:4,9:9"
|    LABOUR_MAP_DEPOT="3:9,59:12"
|    LABOUR_MAP_UNIT="7:1"
|
| Static arrays below are the fallback defaults (current production set).
|
| If a labour or depot is missing here, the bill is NOT posted and a warning
| is written to the log ("missing SCM-to-Accounts ID mapping").
*/

$parseLabourMap = function (?string $value, array $default): array {
    if (blank($value)) {
        return $default;
    }

    return collect(explode(',', $value))
        ->map(fn ($pair) => explode(':', trim((string) $pair)))
        ->filter(fn ($pair) => count($pair) === 2 && is_numeric($pair[0]) && is_numeric($pair[1]))
        ->mapWithKeys(fn ($pair) => [(int) $pair[0] => (int) $pair[1]])
        ->all();
};

return [
    /*
     * SCM labour ID => Accounts labour_infos ID (identity — SCM stores Accounts IDs).
     */
    'labour' => $parseLabourMap(env('LABOUR_MAP_LABOUR'), [
        4 => 4, 5 => 5, 6 => 6, 7 => 7, 8 => 8, 9 => 9, 10 => 10,
        11 => 11, 12 => 12, 13 => 13, 14 => 14, 15 => 15, 16 => 16,
        17 => 17, 18 => 18, 19 => 19, 20 => 20, 22 => 22, 23 => 23,
    ]),

    /*
     * SCM sector (depot) ID => Accounts sector ID, matched by depot name.
     */
    'depot' => $parseLabourMap(env('LABOUR_MAP_DEPOT'), [
        1 => 1,    // Bosila
        2 => 8,    // Ashra(farm)
        3 => 9,    // Central Office(Farm)
        4 => 11,   // Feed Mill SalesPoint (Sanebandha)
        5 => 12,   // Feed Mill-1 (Farm-Sanabanda) -> Feed Mill-1 (Farm)
        6 => 13,   // Rajshahi Depot
        7 => 14,   // Shikarpur Depot (Cumilla)
        8 => 15,   // Narsingdi Depot
        9 => 16,   // Thakurgaon Depot
        10 => 17,  // Shambhuganj depot
        11 => 18,  // Feed Mill-2 Depot (Sadhin) -> Feed Mill-2 Depot (Mono)
        12 => 19,  // Feed Mill-2 (Mono)
        13 => 20,  // Sirajganj Depot
        16 => 21,  // Rangpur Depot
        17 => 22,  // Cumilla Egg Sales Point
        18 => 23,  // Barishal Depot
        19 => 24,  // Bhola Depot
        20 => 25,  // Sanabandha Hatchery
        21 => 26,  // Comilla Hatchery
        22 => 27,  // Chattogram Depot
        23 => 28,  // Sylhet Depot
        24 => 29,  // Fertilizer Plant 1
        25 => 30,  // Mahishmara
        26 => 31,  // Baganbari
        27 => 32,  // Engineering Department
        28 => 33,  // SherpurChala
        29 => 34,  // 1-4 Shed
        30 => 35,  // 5-6 Shed
        31 => 36,  // Transport Unit
        32 => 37,  // Fertilizer Plant 2
        33 => 38,  // Khulna Depot
        34 => 39,  // Konapara Egg Sales Point
        37 => 57,  // Ashra Bazar Branch
        39 => 40,  // Muksudpur Depot
        40 => 56,  // SDS Farm
        41 => 55,  // Head Office
        42 => 54,  // Feed Mill-3 (Mono)
        43 => 53,  // Thakurgaon Godown
        44 => 52,  // Central Egg Store
        45 => 51,  // Demo Trail Farm
        46 => 50,  // Diesel Picup store
        47 => 49,  // Diesel Store
        48 => 48,  // Engineering Warehouse
        49 => 47,  // Engineering Workshop
        50 => 46,  // SECURITY UNIT
        51 => 45,  // Dinajpur Warehouse
        53 => 43,  // Pathgram (Lalmonirhat)
        55 => 42,  // Birol (Dinajpur)
        57 => 41,  // Lab Central Office (Farm)
        58 => 36,  // Transport Unit
        59 => 12,  // Feed Mill-1 (Farm)
        60 => 21,  // Rangpur Depot
        61 => 23,  // Barishal Depot
        62 => 24,  // Bhola Depot
        63 => 28,  // Sylhet Depot
        64 => 27,  // Chattogram Depot
        65 => 38,  // Khulna Depot
        66 => 29,  // Fertilizer Plant 1
        67 => 37,  // Fertilizer Plant 2
        68 => 8,   // Ashra(farm)
        69 => 13,  // Rajshahi Depot
        70 => 14,  // Shikarpur Depot (Cumilla)
        71 => 15,  // Narsingdi Depot
        72 => 16,  // Thakurgaon Depot
        73 => 17,  // Shambhuganj depot
        74 => 20,  // Sirajganj Depot
        75 => 39,  // Konapara Egg Sales Point
    ]),

    /*
     * SCM unit ID => Accounts unit ID (kg = 1). Unmapped units fall back
     * to default_unit_id — every Accounts labour contract is per kg.
     */
    'unit' => $parseLabourMap(env('LABOUR_MAP_UNIT'), [
        7 => 1,    // Kg
        37 => 1,   // Kg
        45 => 1,   // KG
    ]),

    'default_unit_id' => 1,

    'work_types' => [
        'Production' => 'Production',
        'GRN' => 'GRN',
        'Transfer' => 'Transfer',
        'Receive' => 'Receive',
    ],
];
