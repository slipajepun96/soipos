<?php

namespace App\Http\Controllers;

use App\Support\PosLock;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** The screen in front of the POS: scan a member's code to open it, or to hand it over. */
class PosLockController extends Controller
{
    public function show(Request $request): Response|RedirectResponse
    {
        return PosLock::isOpen($request) ? redirect()->route('sales.pos') : Inertia::render('Sales/PosLock', [
            // The phone app has its own POS, but opens the joint event POS on the website.
            'forJointEvent' => str_contains((string) $request->session()->get('url.intended'), '/joint-pos'),
        ]);
    }

    public function unlock(Request $request): RedirectResponse
    {
        $request->validate(['code' => ['required', 'string', 'max:100']], ['code.required' => __('Scan your code.')]);
        $seller = PosLock::findByCode($request->input('code'))
            ?? throw ValidationException::withMessages(['code' => __('This is not the code of anyone in this store.')]);

        $handover = PosLock::isOpen($request); // scanned on the POS itself: stay on that page
        PosLock::open($request, $seller);

        return ($handover ? back(fallback: route('sales.pos')) : redirect()->intended(route('sales.pos')))
            ->with(['type' => 'success', 'message' => __('Sales are now recorded under :name.', ['name' => $seller->name])]);
    }

    public function lock(Request $request): RedirectResponse
    {
        PosLock::close($request);

        return redirect()->route('pos.lock');
    }
}
