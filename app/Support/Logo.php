<?php

namespace App\Support;

use Illuminate\Support\Facades\Storage;

/** The company logo on printed documents. Stored on the public disk under logos/. */
class Logo
{
    /** Largest logo on an 80mm receipt, in points. */
    public const RECEIPT_WIDTH = 130;

    public const RECEIPT_HEIGHT = 48;

    public static function url(?string $path): ?string
    {
        return $path ? '/storage/'.$path : null;
    }

    /**
     * The logo fitted in a box, ready for DomPDF (embedded, so it needs no file access).
     *
     * @return array{src:string,width:float,height:float}|null  size in points
     */
    public static function fit(?string $path, float $maxWidth, float $maxHeight): ?array
    {
        $file = $path ? Storage::disk('public')->path($path) : null;
        $size = $file && is_file($file) ? @getimagesize($file) : false;
        if (! $size || ! $size[0] || ! $size[1]) {
            return null;
        }
        $scale = min($maxWidth / $size[0], $maxHeight / $size[1], 1);

        return [
            'src' => 'data:'.$size['mime'].';base64,'.base64_encode(file_get_contents($file)),
            'width' => round($size[0] * $scale, 1),
            'height' => round($size[1] * $scale, 1),
        ];
    }

    /** Paper the logo takes on an 80mm receipt, in points. */
    public static function receiptSpace(?string $path): float
    {
        $logo = self::fit($path, self::RECEIPT_WIDTH, self::RECEIPT_HEIGHT);

        return $logo ? $logo['height'] + 6 : 0;
    }

    public static function delete(?string $path): void
    {
        if ($path && str_starts_with($path, 'logos/')) {
            Storage::disk('public')->delete($path);
        }
    }
}
