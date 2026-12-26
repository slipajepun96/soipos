<?php

namespace App\Http\Controllers;

use App\Http\Requests\ProfileUpdateRequest;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Redirect;
use Inertia\Inertia;
use Inertia\Response;

class ProfileController extends Controller
{
    /**
     * Display the user's profile form.
     */
    public function edit(Request $request): Response
    {
        return Inertia::render('Profile/Edit', [
            'mustVerifyEmail' => $request->user() instanceof MustVerifyEmail,
            'status' => session('status'),
        ]);
    }

    /**
     * Update the user's profile information.
     */
    public function update(ProfileUpdateRequest $request): RedirectResponse
    {
        // Name only: the email is the login and is changed by the company owner.
        $request->user()->update(['name' => $request->validated('name')]);

        return Redirect::route('profile.edit')->with(['type' => 'success', 'message' => __('Profile saved.')]);
    }

    /** Change your own password (needs the current one). */
    public function updatePassword(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => ['required', 'confirmed', \Illuminate\Validation\Rules\Password::defaults(), 'different:current_password'],
        ], [
            'current_password.current_password' => __('The current password is wrong.'),
            'password.different' => __('Choose a password different from the current one.'),
        ]);

        $request->user()->update(['password' => $validated['password']]);

        return back()->with(['type' => 'success', 'message' => __('Password changed.')]);
    }
}
