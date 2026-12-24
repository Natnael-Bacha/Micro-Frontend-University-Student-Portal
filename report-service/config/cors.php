<?php

return [
    'paths' => ['api/*'],

    'allowed_methods' => ['*'],

    'allowed_origins' => array_values(array_map(
        'trim',
        array_filter(explode(',', (string) env('CORS_ALLOWED_ORIGINS', 'http://localhost:3000,http://localhost:5000,http://localhost:5001,http://localhost:5002,http://localhost:5003'))),
    )),

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['*'],

    'exposed_headers' => ['X-User-Role', 'X-User-Id', 'Content-Disposition'],

    'max_age' => 0,

    'supports_credentials' => false,
];
