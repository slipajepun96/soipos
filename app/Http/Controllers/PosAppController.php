<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\PosDevice;
use App\Models\Product;
use App\Models\Sale;
use App\Models\Setting;
use App\Models\Store;
use App\Models\User;
use App\Services\SaleService;
use App\Support\CurrentCompany;
use App\Support\CurrentStore;
use App\Support\PosData;
use App\Support\PosLock;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * The POS inside the phone app (resources/js/pos-app). It keeps working without a connection:
 * it holds a copy of data() and sends each sale to sale(), at once or when it is back online.
 */
class PosAppController extends Controller
{
    /** Called by the website while signed in inside the app: lets the app's own POS work in this store. */
    public function open(Request $request): JsonResponse
    {
        abort_if($request->user()->is_master_admin, 403, __('Platform support uses the POS on the website.'));

        return response()->json([
            'token' => PosDevice::issue($request->user(), CurrentStore::id()),
            'user' => $request->user()->only(['id', 'role']),
            'store_id' => CurrentStore::id(),
        ], 201);
    }

    public function close(Request $request): JsonResponse
    {
        $request->attributes->get('pos_device')->delete();

        return response()->json(['ok' => true]);
    }

    public function data(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            ...PosData::get(),
            // To keep stock right while offline: what each Bakul takes out of stock.
            'bundles' => Product::where('is_active', '1')->where('is_bundle', true)->with('bundleItems.component')->get()
                ->mapWithKeys(fn ($p) => [$p->id => $p->bundleItems
                    ->filter(fn ($i) => $i->component?->track_stock && ! $i->component->is_bundle)
                    ->map(fn ($i) => ['product_id' => $i->component->id, 'quantity' => (float) $i->quantity])->values()]),
            'user' => $user->only(['id', 'name', 'email', 'role', 'company_id', 'is_master_admin']),
            'store' => Store::find(CurrentStore::id())->only(['id', 'name', 'code']),
            'company' => [
                'is_owner' => $user->isOwner(),
                'plan' => Company::find(CurrentCompany::id())?->plan,
                'business_type' => Company::find(CurrentCompany::id())?->business_type,
                'store_count' => $user->availableStores()->count(),
            ],
            'shop' => collect(Setting::store())->only(['store_name', 'company_name', 'company_reg_no', 'address', 'phone', 'email', 'receipt_footer']),
            // Lets the phone recognise a scanned code offline. The codes cannot be worked out from this.
            'staff' => User::where('company_id', CurrentCompany::id())->where('is_active', true)->whereNotNull('access_code')->get()
                ->filter(fn (User $u) => $u->canUseStore(CurrentStore::id()))
                ->map(fn (User $u) => ['id' => (string) $u->getKey(), 'name' => $u->name, 'check' => hash('sha256', PosLock::fingerprint($u, CurrentStore::id()))])
                ->values(),
        ]);
    }

    /** The QR picture itself, which the phone keeps for taking payments offline. */
    public function duitnowQr(): BinaryFileResponse
    {
        $path = Str::after((string) Setting::store()['duitnow_qr'], '/storage/');
        $disk = Storage::disk('public');
        abort_unless($path !== '' && $disk->exists($path), 404);

        return response()->file($disk->path($path));
    }

    /**
     * A sale made on the phone. `client_uuid` makes sending it again harmless. With `offline` the
     * customer has already paid and left, so it is recorded as it happened, at the price and tax
     * the phone showed, even when stock or settings have changed since.
     */
    public function sale(Request $request, SaleService $sales): JsonResponse
    {
        $offline = $request->boolean('offline');
        abort_unless($offline || PosLock::hasSeller(), 423, __('Scan your code again to continue.'));
        $data = $request->validate([
            ...SaleService::rules($offline, $request->filled('table_item_ids')),
            'client_uuid' => ['required', 'uuid'],
            'offline' => ['boolean'],
            ...($offline ? [
                'document_type' => ['required', 'in:receipt'],
                'sold_at' => ['required', 'date'],
                'reference' => ['required', 'string', 'max:20'],
                'seller' => ['nullable', 'array'],
                'seller.id' => ['nullable', 'string'],
                'seller.key' => ['nullable', 'string'],
                'items.*.name' => ['required', 'string', 'max:255'],
                'items.*.tax_rate' => ['nullable', 'numeric', 'between:0,100'],
                'tax' => ['required', 'array'],
                'tax.enabled' => ['required', 'boolean'],
                'tax.inclusive' => ['required', 'boolean'],
                'tax.name' => ['nullable', 'string', 'max:50'],
                'tax.reg_no' => ['nullable', 'string', 'max:100'],
                'tax.rate' => ['required', 'numeric', 'between:0,100'],
                'tax.service_charge_enabled' => ['required', 'boolean'],
                'tax.service_charge_rate' => ['required', 'numeric', 'between:0,100'],
            ] : []),
        ], [], SaleService::attributes());
        unset($data['sale_date']);

        $saved = fn () => Sale::with('items', 'payments')->where('client_uuid', $data['client_uuid'])->first();
        if ($sale = $saved()) {
            return response()->json(['sale' => $sale]);
        }

        $seller = PosLock::recordedBy();
        if ($offline) {
            [$seller, $note] = $this->offlineSeller($data['seller'] ?? [], $request->user());
            $soldAt = Carbon::parse($data['sold_at'])->setTimezone(config('app.timezone'));
            if ($soldAt->isFuture() || $soldAt->lt(now()->subDays(60))) {
                $soldAt = now(); // the phone's clock is wrong
            }
            $data['sold_at'] = $soldAt;
            $data['sale_date'] = $soldAt->toDateString();
            $data['notes'] = Str::limit(trim("Sold offline, temporary receipt {$data['reference']}. {$note}"), 2000);
            foreach (['rate', 'service_charge_rate'] as $key) {
                $data['tax'][$key] = (float) $data['tax'][$key];
            }
            foreach (['enabled', 'inclusive', 'service_charge_enabled'] as $key) {
                $data['tax'][$key] = (bool) $data['tax'][$key];
            }
        }

        try {
            $sale = PosLock::sellingAs($seller, fn () => $sales->create($data));
        } catch (UniqueConstraintViolationException $e) {
            // The first attempt was still being saved when the phone tried again.
            $sale = $saved() ?? throw $e;
        }

        return response()->json(['sale' => $sale], 201);
    }

    /** @return array{0:User,1:string} who sold it, and a note when that could not be checked */
    private function offlineSeller(array $seller, User $login): array
    {
        $id = (string) ($seller['id'] ?? '');
        if ($user = PosLock::verify($id, (string) ($seller['key'] ?? ''))) {
            return [$user, ''];
        }
        // Their card was replaced, or they left the store, between the sale and sending it.
        $user = $id === '' ? null : User::where('company_id', CurrentCompany::id())->find($id);

        return $user ? [$user, 'The seller\'s card could not be checked.'] : [$login, 'The seller is not known.'];
    }

    public function void(Request $request, Sale $sale, SaleService $sales): JsonResponse
    {
        $sales->voidWithApproval($sale, $request->all(), PosLock::recordedBy());

        return response()->json(['message' => __(':receipt_no voided and stock returned.', ['receipt_no' => $sale->receipt_no])]);
    }
}
