<?php

namespace App\Support;

use InvalidArgumentException;

/** Barcodes for printed documents. */
class Barcode
{
    /** Code 128 bar and space widths, by symbol value (106 = stop). */
    private const PATTERNS = [
        '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
        '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
        '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
        '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
        '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
        '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
        '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
        '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
        '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
        '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
        '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
    ];

    /** Paper height (points) one barcode with its number takes on a receipt. */
    public const PRINT_HEIGHT = 50;

    private const START_B = 104;

    private const STOP = 106;

    /**
     * Code 128 as an SVG image for <img src>, with its width in mm. The default bar of 0.25 mm
     * is exactly 2 dots on a 203 dpi receipt printer, so bars stay even.
     *
     * @return array{src:string,width:float,height:float}
     */
    public static function code128(string $text, float $barMm = 0.25, float $heightMm = 10): array
    {
        if (! preg_match('/^[\x20-\x7E]+$/', $text)) {
            throw new InvalidArgumentException(__('Only plain letters, digits and symbols can be put in a barcode.'));
        }
        $values = array_map(fn ($c) => ord($c) - 32, str_split($text));
        $check = self::START_B;
        foreach ($values as $i => $value) {
            $check += $value * ($i + 1);
        }

        $x = 0;
        $bars = '';
        foreach ([self::START_B, ...$values, $check % 103, self::STOP] as $symbol) {
            foreach (str_split(self::PATTERNS[$symbol]) as $i => $width) {
                if ($i % 2 === 0) {
                    $bars .= "<rect x=\"{$x}\" y=\"0\" width=\"{$width}\" height=\"40\" fill=\"#000\"/>";
                }
                $x += (int) $width;
            }
        }
        $svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"{$x}\" height=\"40\" viewBox=\"0 0 {$x} 40\" preserveAspectRatio=\"none\">{$bars}</svg>";

        return ['src' => 'data:image/svg+xml;base64,'.base64_encode($svg), 'width' => $x * $barMm, 'height' => $heightMm];
    }
}
