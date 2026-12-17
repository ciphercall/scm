<?php

return [
    'page' => [
        'size' => 'A4',
        'margin' => ['top' => 10, 'right' => 10, 'bottom' => 15, 'left' => 10],
    ],
    'company' => [
        'name' => env('APP_NAME', 'Supply Chain'),
        'address' => 'Dhaka, Bangladesh',
        'phone' => '+880 0000 000000',
        'logo' => public_path('images/logo.png'),
    ],
    'layout' => [
        'header' => true,
        'footer' => true,
    ],
    'styles' => [
        'font_family' => 'sans-serif',
        'primary_color' => '#1f2937',
    ],
];