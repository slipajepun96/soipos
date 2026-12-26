<?php

namespace App\Http\Controllers;

use App\Models\DiningTable;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\Setting;
use App\Models\Store;
use App\Services\TableOrderService;
use App\Support\CurrentStore;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** What a customer sees after scanning the QR code on their table. No login. */
class PublicTableController extends Controller
{
    public function __construct(private TableOrderService $orders) {}

    public function show(string $token): Response
    {
        $table = $this->table($token);
        if (! $this->takesOrders($table)) {
            return Inertia::render('Public/TableClosed', ['table' => $table->name, 'shop' => $this->shop()]);
        }

        return Inertia::render('Public/TableOrder', [
            'token' => $token,
            'table' => $table->name,
            'shop' => $this->shop(),
            'menu' => fn () => $this->menu(),
            'order' => fn () => $this->order($table),
        ]);
    }

    public function store(Request $request, string $token): RedirectResponse
    {
        $table = $this->table($token);
        if (! $this->takesOrders($table)) {
            return redirect()->route('table.show', $token);
        }
        $data = $request->validate([
            'batch' => ['required', 'uuid'],
            'items' => ['required', 'array', 'min:1', 'max:50'],
            'items.*.product_id' => ['required', 'string'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:50'],
            'items.*.note' => ['nullable', 'string', 'max:200'],
        ], ['items.required' => __('Choose at least one item.')]);

        // Prices come from the menu here, never from the phone; weighed items are ordered from staff.
        $onMenu = collect($this->menu())->pluck('items')->flatten(1)->pluck('id')->flip();
        $items = array_map(fn ($i) => ['product_id' => $i['product_id'], 'quantity' => $i['quantity'], 'note' => $i['note'] ?? null],
            array_filter($data['items'], fn ($i) => $onMenu->has($i['product_id'])));
        if (count($items) !== count($data['items'])) {
            return back()->withErrors(['items' => __('Something you chose is no longer available. Refresh the page and try again.')]);
        }
        $this->orders->add($table, $items, $data['batch'], null);

        return redirect()->route('table.show', $token);
    }

    /** QR ordering is an add-on; the tables themselves are not. */
    private function takesOrders(DiningTable $table): bool
    {
        return (bool) Store::with('company')->find($table->store_id)?->hasQrOrdering();
    }

    private function shop(): array
    {
        return ['name' => Setting::store()['store_name'], 'phone' => Setting::store()['phone']];
    }

    /** The code's table; also switches this request to that table's store. */
    private function table(string $token): DiningTable
    {
        $table = DiningTable::withoutGlobalScope('store')->where('token', $token)->firstOrFail();
        $store = Store::with('company')->whereKey($table->store_id)->where('is_active', true)->first();
        abort_unless($store?->company?->canOperate() && $store->company->isRestaurant(), 404);
        CurrentStore::set($table->store_id);

        return $table;
    }

    /** @return array<int,array{name:string,items:array}> */
    private function menu(): array
    {
        $left = $this->orders->left();
        $products = Product::where('is_active', '1')->where('sold_by', '!=', 'weight')->orderBy('product_name')->get();
        $categories = ProductCategory::orderBy('product_categories_name')->pluck('product_categories_name', 'id');

        return $products->groupBy(fn ($p) => $categories->has($p->product_category_id) ? $p->product_category_id : '')
            ->map(fn ($items, $id) => [
                'name' => $categories[$id] ?? 'Others',
                'last' => $id === '',
                'items' => $items->map(fn (Product $p) => [
                    'id' => $p->id,
                    'name' => TableOrderService::label($p),
                    'description' => $p->product_description,
                    'price' => (float) $p->product_price,
                    'image' => $p->product_img_address,
                    'left' => $left[$p->id] ?? null,
                ])->values()->all(),
            ])
            ->sortBy([['last', 'asc'], ['name', 'asc']])->values()->all();
    }

    private function order(DiningTable $table): ?array
    {
        $items = $table->openOrder()->with('items')->first()?->items;

        return $items?->isNotEmpty() ? [
            'items' => $items->map(fn ($i) => $i->only(['id', 'name', 'quantity', 'note'])
                + ['amount' => round($i->quantity * $i->unit_price, 2), 'served' => $i->served_at !== null])->values(),
            ...$this->orders->bill($items),
        ] : null;
    }
}
