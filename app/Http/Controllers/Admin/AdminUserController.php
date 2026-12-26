<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Store;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;

/**
 * Master admin: every account on the platform. Each user belongs to one company (or none:
 * a master admin only). Company users log in with email + password; master admins with Google.
 * Company owners normally manage their own staff on their company page.
 */
class AdminUserController extends Controller
{
    public function index()
    {
        return Inertia::render('Admin/Users', [
            'users' => User::with(['stores:id,name', 'company:id,name'])->orderBy('name')->get()
                ->map(fn (User $u) => $u->only(['id', 'name', 'email', 'avatar', 'is_master_admin', 'is_active', 'role', 'company_id', 'created_at']) + [
                    'company_name' => $u->company?->name,
                    'google_linked' => (bool) $u->google_id,
                    'store_ids' => $u->stores->pluck('id'),
                    'store_names' => $u->stores->pluck('name'),
                ]),
            'companies' => Company::orderBy('name')->get(['id', 'name']),
            'stores' => Store::orderBy('name')->get(['id', 'name', 'is_active', 'company_id']),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validated($request);

        DB::transaction(function () use ($data) {
            $user = User::create(['name' => $data['name'], 'email' => $data['email'], 'password' => $data['password'] ?? null, 'is_active' => true]);
            $user->forceFill([
                'is_master_admin' => $data['is_master_admin'] ?? false,
                'company_id' => $data['company_id'] ?? null,
                'role' => $data['role'] ?? 'cashier',
            ])->save();
            $user->stores()->sync($user->company_id && $user->role !== 'owner' ? ($data['store_ids'] ?? []) : []);
        });

        return back()->with(['type' => 'success', 'message' => ($data['is_master_admin'] ?? false)
            ? __(':email added. They sign in with Google at the admin login.', ['email' => $data['email']])
            : __(':email added. They log in with the password you set.', ['email' => $data['email']])]);
    }

    public function update(Request $request, User $user): RedirectResponse
    {
        $data = $this->validated($request, $user);
        $self = $request->user()->is($user);

        DB::transaction(function () use ($user, $data, $self) {
            $user->fill(['name' => $data['name'], 'email' => $data['email']]);
            if (! empty($data['password'])) {
                $user->password = $data['password'];
            }
            if ($user->isDirty('email')) {
                // A different Google account: unlink the old one; the new one links on first sign-in.
                $user->forceFill(['google_id' => null, 'avatar' => null]);
            }
            if (! $self) { // you cannot lock yourself out
                $user->is_master_admin = $data['is_master_admin'] ?? false;
                $user->is_active = $data['is_active'] ?? true;
            }
            $user->company_id = $data['company_id'] ?? null;
            $user->role = $data['role'] ?? 'cashier';
            $user->save();
            $user->stores()->sync($user->company_id && $user->role !== 'owner' ? ($data['store_ids'] ?? []) : []);
        });

        return back()->with(['type' => 'success', 'message' => __('User :name saved.', ['name' => $user->name])]);
    }

    public function destroy(Request $request, User $user): RedirectResponse
    {
        if ($request->user()->is($user)) {
            return back()->with(['type' => 'error', 'message' => __('You cannot delete your own account.')]);
        }
        if (Company::where('owner_id', $user->id)->exists()) {
            return back()->with(['type' => 'error', 'message' => __(':name is a company\'s account holder. Make someone else the account holder first.', ['name' => $user->name])]);
        }
        $user->delete();

        return back()->with(['type' => 'success', 'message' => __('User :name deleted.', ['name' => $user->name])]);
    }

    private function validated(Request $request, ?User $user = null): array
    {
        $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        $companyId = $request->input('company_id') ?: null;
        $request->merge(['company_id' => $companyId]);

        return $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user?->id)],
            'password' => [$user || $request->boolean('is_master_admin') ? 'nullable' : 'required_with:company_id', 'nullable', 'string', Password::defaults()],
            'is_master_admin' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
            'company_id' => ['nullable', 'string', Rule::exists('companies', 'id')],
            'role' => ['nullable', Rule::in(User::ROLES)],
            'store_ids' => ['array'],
            'store_ids.*' => ['string', Rule::exists('stores', 'id')->where('company_id', $companyId)],
        ], [
            'email.unique' => __('This email already has an account.'),
            'password.required_with' => __('Set a password: company users log in with email and password.'),
            'store_ids.*.exists' => __('Pick stores of the selected company only.'),
        ], [
            'store_ids.*' => 'store',
        ]);
    }
}
