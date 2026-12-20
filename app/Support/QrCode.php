<?php

namespace App\Support;

use BaconQrCode\Common\ErrorCorrectionLevel;
use BaconQrCode\Encoder\Encoder;

/** QR codes for printed documents. */
class QrCode
{
    /** An SVG image for <img src>. Medium error correction: still scans with a stain on it. */
    public static function svg(string $text, string $color = '#000'): string
    {
        $matrix = Encoder::encode($text, ErrorCorrectionLevel::M(), 'UTF-8')->getMatrix();
        $size = $matrix->getWidth();
        $bars = '';
        for ($y = 0; $y < $size; $y++) {
            for ($x = 0; $x < $size; $x++) {
                for ($run = 0; $x + $run < $size && $matrix->get($x + $run, $y) === 1; $run++);
                if ($run) {
                    $bars .= "<rect x=\"{$x}\" y=\"{$y}\" width=\"{$run}\" height=\"1.02\"/>"; // a hair taller: no white lines between rows
                    $x += $run;
                }
            }
        }

        return 'data:image/svg+xml;base64,'.base64_encode(
            "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 {$size} {$size}\" width=\"{$size}\" height=\"{$size}\" fill=\"{$color}\">{$bars}</svg>",
        );
    }
}
