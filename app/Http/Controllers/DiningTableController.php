<?php

namespace App\Http\Controllers;

use App\Models\DiningTable;
use App\Models\Setting;
use App\Models\Store;
use App\Support\CurrentStore;
use App\Support\QrCode;
use App\Support\StoreRule;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** Restaurant tables of a store, and their printed QR codes. */
class DiningTableController extends Controller
{
    private const MAX = 200;

    public function index(): Response
    {
        $busy = DiningTable::has('openOrder')->pluck('id')->flip();

        return Inertia::render('Tables', [
            'qrOrdering' => $this->hasQrOrdering(),
            'tables' => DiningTable::inOrder()->map(fn (DiningTable $t) => [
                'id' => $t->id, 'name' => $t->name, 'url' => $t->orderUrl(), 'busy' => $busy->has($t->id),
            ]),
        ]);
    }

    /** One table by name, or the next few numbers at once. */
    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['nullable', 'required_without:count', 'string', 'max:20', StoreRule::unique('dining_tables', 'name')],
            'count' => ['nullable', 'integer', 'min:1', 'max:100'],
        ], ['name.unique' => __('You already have this table.'), 'name.required_without' => __('Enter a table number.')], ['name' => __('table number')]);

        $names = DiningTable::pluck('name');
        $new = $data['count'] ?? null
            ? range((int) $names->filter(fn ($n) => ctype_digit((string) $n))->max() + 1, (int) $names->filter(fn ($n) => ctype_digit((string) $n))->max() + $data['count'])
            : [trim($data['name'])];
        if ($names->count() + count($new) > self::MAX) {
            throw ValidationException::withMessages([$data['count'] ?? null ? 'count' : 'name' => __('A store can have up to :count tables.', ['count' => self::MAX])]);
        }
        DB::transaction(fn () => collect($new)->each(fn ($name) => DiningTable::create(['name' => (string) $name])));

        return back()->with(['type' => 'success', 'message' => count($new) === 1 ? __('Table :name added.', ['name' => $new[0]]) : __(':count tables added.', ['count' => count($new)])]);
    }

    public function update(Request $request, DiningTable $table): RedirectResponse
    {
        $data = $request->validate(
            ['name' => ['required', 'string', 'max:20', StoreRule::unique('dining_tables', 'name')->ignore($table->id)]],
            ['name.unique' => __('You already have this table.')], ['name' => __('table number')],
        );
        $table->update($data);
        $table->openOrder?->update(['table_name' => $table->name]);

        return back()->with(['type' => 'success', 'message' => __('Table :name saved.', ['name' => $table->name]).($this->hasQrOrdering() ? ' '.__('Print its QR code again.') : '')]);
    }

    /** The old QR code stops working, e.g. after someone ordered from home with a photo of it. */
    public function renewCode(DiningTable $table): RedirectResponse
    {
        $table->update(['token' => DiningTable::newToken()]);

        return back()->with(['type' => 'success', 'message' => __('Table :name has a new QR code. Print it and replace the old one.', ['name' => $table->name])]);
    }

    public function destroy(DiningTable $table): RedirectResponse
    {
        if ($table->openOrder()->exists()) {
            return back()->with(['type' => 'error', 'message' => __('Table :name still has an open order.', ['name' => $table->name])]);
        }
        $table->delete();

        return back()->with(['type' => 'success', 'message' => __('Table :name deleted.', ['name' => $table->name])]);
    }

    /** A5 page per table, to print and put on it. */
    public function qrCodes(Request $request)
    {
        abort_unless($this->hasQrOrdering(), 403, __('QR ordering is off for this store.'));
        $tables = DiningTable::inOrder();
        if ($only = $request->query('table')) {
            $tables = $tables->where('id', $only)->values();
        }
        abort_if($tables->isEmpty(), 404, __('Add a table first.'));

        return Pdf::loadView('pdf.table-qr', ['pages' => $this->pages($tables), 'shop' => Setting::store()['store_name']])
            ->setPaper('a5')
            ->stream($tables->count() === 1 ? 'Table-'.Str::slug($tables[0]->name).'-QR.pdf' : 'Table-QR-codes.pdf');
    }

    private function hasQrOrdering(): bool
    {
        return (bool) Store::with('company')->find(CurrentStore::id())?->hasQrOrdering();
    }

    private function pages(Collection $tables): Collection
    {
        return $tables->map(fn (DiningTable $t) => ['name' => $t->name, 'qr' => QrCode::svg($t->orderUrl(), '#096f86')]);
    }
}
