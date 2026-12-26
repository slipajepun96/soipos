<?php

namespace App\Http\Controllers;

use App\Http\Middleware\SetLocale;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Validation\Rule;

class LanguageController extends Controller
{
    /** Remembered in this browser, and in the account of whoever is signed in. */
    public function update(Request $request): JsonResponse
    {
        $locale = $request->validate(['locale' => ['required', Rule::in(config('app.locales'))]])['locale'];
        $request->user()?->forceFill(['locale' => $locale])->save();
        Cookie::queue(SetLocale::COOKIE, $locale, 60 * 24 * 365);

        return response()->json(['locale' => $locale]);
    }
}
