<?php

namespace App\Http\Middleware;

use App\Support\AppPages;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery as BasePreventRequestForgery;

class PreventRequestForgery extends BasePreventRequestForgery
{
    /**
     * Requests of the phone app's pages carry their sign-in in a header and use no cookie (StartSession),
     * so another website cannot make them on someone's behalf.
     */
    protected function tokensMatch($request)
    {
        return AppPages::token($request) !== null || parent::tokensMatch($request);
    }
}
