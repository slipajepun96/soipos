<?php

namespace App\Http\Controllers\Company;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

/**
 * The owner adds members (email + a starting password), their role and their stores.
 * Owners use every store; managers and cashiers only the stores they are assigned to.
 * The owner can also set a new password for anyone else who forgot theirs.
 */
class CompanyStaffController extends Controller
{
    public function store(Request $request): RedirectResponse
    {
        $company = $request->user()->company()->firstOrFail();
        $data = $this->validated($request, $company);

        DB::transaction(function () use ($data, $company) {
            $user = User::create(['name' => $data['name'], 'email' => $data['email'], 'password' => $data['password'], 'is_active' => true]);
            $user->forceFill(['company_id' => $company->id, 'role' => $data['role']])->save();
            $user->stores()->sync($data['role'] === 'owner' ? [] : ($data['store_ids'] ?? []));
        });

        return back()->with(['type' => 'success', 'message' => __(':email added. Give them the password you set, and print their code to open the POS.', ['email' => $data['email']])]);
    }

    public function update(Request $request, User $user): RedirectResponse
    {
        $company = $request->user()->company()->firstOrFail();
        abort_unless($user->company_id === $company->id, 404);
        $data = $this->validated($request, $company, $user);
        // The account holder and yourself keep their role and access, so nobody locks the company out.
        $locked = $request->user()->is($user) || $user->id === $company->owner_id;

        DB::transaction(function () use ($user, $data, $locked) {
            $user->fill(['name' => $data['name'], 'email' => $data['email']]);
            if (! $locked && ! empty($data['password'])) {
                $user->password = $data['password']; // forgotten password: the owner sets a new one
            }
            if (! $locked) {
                $user->role = $data['role'];
                $user->is_active = $data['is_active'] ?? true;
            }
            $user->save();
            $user->stores()->sync($user->role === 'owner' ? [] : ($data['store_ids'] ?? []));
        });

        return back()->with(['type' => 'success', 'message' => __(':name saved.', ['name' => $user->name])]);
    }

    /** Lost or copied card: a new code; the old one stops working at once. */
    public function renewCode(Request $request, User $user): RedirectResponse
    {
        abort_unless($user->company_id === $request->user()->company_id, 404);
        $user->forceFill(['access_code' => User::newAccessCode()])->save();

        return back()->with(['type' => 'success', 'message' => __(':name has a new code. Print it; the old one no longer works.', ['name' => $user->name])]);
    }

    public function destroy(Request $request, User $user): RedirectResponse
    {
        $company = $request->user()->company()->firstOrFail();
        abort_unless($user->company_id === $company->id, 404);
        if ($request->user()->is($user) || $user->id === $company->owner_id) {
            return back()->with(['type' => 'error', 'message' => __('The account holder cannot be removed.')]);
        }
        $user->delete();

        return back()->with(['type' => 'success', 'message' => __(':name removed.', ['name' => $user->name])]);
    }

    private function validated(Request $request, Company $company, ?User $user = null): array
    {
        $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);

        return $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user?->id)],
            'password' => [$user ? 'nullable' : 'required', 'string', Password::defaults()],
            'role' => ['required', Rule::in(User::ROLES)],
            'is_active' => ['sometimes', 'boolean'],
            'store_ids' => ['array'],
            'store_ids.*' => ['string', Rule::exists('stores', 'id')->where('company_id', $company->id)],
        ], [
            'email.unique' => __('This email already has a SoiPOS account (in this or another company).'),
        ], [
            'store_ids.*' => 'store',
        ]);
    }
}
