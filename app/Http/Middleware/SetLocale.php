<?php

namespace App\Http\Middleware;

use App\Support\AppPages;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cookie;
use Symfony\Component\HttpFoundation\Response;

/**
 * The language of this request: pages, messages, PDFs and emails.
 * First what the person chose, then what their browser asks for, else English.
 */
class SetLocale
{
    public const COOKIE = 'locale';

    public function handle(Request $request, Closure $next): Response
    {
        app()->setLocale($this->locale($request));

        return $next($request);
    }

    private function locale(Request $request): string
    {
        if ($request->is('ms', 'ms/*')) { // the Malay address of the public pages
            Cookie::queue(self::COOKIE, 'ms', 60 * 24 * 365);

            return 'ms';
        }
        if ($request->is('api/*') || AppPages::token($request) !== null) {
            return self::known($request->header('X-Locale')) ?? 'en'; // the app has its own screens: messages in the same language
        }

        return self::known($request->user()?->locale)
            ?? self::known($request->cookie(self::COOKIE))
            ?? $request->getPreferredLanguage(config('app.locales'));
    }

    private static function known(mixed $locale): ?string
    {
        return in_array($locale, config('app.locales'), true) ? $locale : null;
    }
}
