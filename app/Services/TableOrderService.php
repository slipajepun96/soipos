<?php

namespace App\Services;

use App\Models\DiningTable;
use App\Models\Product;
use App\Models\Sale;
use App\Models\TableOrder;
use App\Models\TableOrderItem;
use App\Support\Tax;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Orders of a restaurant table. Waiters (POS) and customers (QR code) add to the same open order;
 * nothing is sold and no stock moves until the POS takes payment, which calls settle().
 */
class TableOrderService
{
    private const MAX_OPEN_ITEMS = 200;

    public function __construct(private StockLedger $ledger) {}

    /**
     * Add items to the table's open order, opening one if needed.
     *
     * @param  array  $items  product_id, quantity, note, and unit_price when staff changed it
     * @param  string  $batch  made by the sender: the same batch twice is saved once
     * @param  string|null  $staff  who took the order; null = the customer
     */
    public function add(DiningTable $table, array $items, string $batch, ?string $staff): TableOrder
    {
        Product::assertQuantities($items);

        return DB::transaction(function () use ($table, $items, $batch, $staff) {
            DiningTable::lockForUpdate()->findOrFail($table->id); // one open order per table
            if ($sent = TableOrderItem::where('batch', $batch)->first()) {
                return $sent->order;
            }
            $order = TableOrder::firstOrCreate(
                ['dining_table_id' => $table->id, 'status' => 'open'], ['table_name' => $table->name],
            );
            if ($order->items()->count() + count($items) > self::MAX_OPEN_ITEMS) {
                throw ValidationException::withMessages(['items' => __('This order is full. Please ask our staff.')]);
            }

            $products = Product::where('is_active', '1')->whereIn('id', collect($items)->pluck('product_id'))->get()->keyBy('id');
            $left = $this->left();
            $asked = [];
            foreach ($items as $item) {
                $product = $products->get($item['product_id'])
                    ?? throw ValidationException::withMessages(['items' => __('Something you chose is no longer available. Refresh the page and try again.')]);
                $asked[$product->id] = ($asked[$product->id] ?? 0) + (float) $item['quantity'];
                $available = $left[$product->id] ?? null;
                if ($available !== null && $asked[$product->id] - $available > 0.0001) {
                    throw ValidationException::withMessages(['items' => $available > 0
                        ? __('Only :available :product left.', ['available' => $available, 'product' => $product->product_name])
                        : __(':product is sold out.', ['product' => $product->product_name])]);
                }
                $order->items()->create([
                    'batch' => $batch,
                    'product_id' => $product->id,
                    'name' => self::label($product),
                    'unit_price' => round((float) ($item['unit_price'] ?? $product->product_price), 2),
                    'quantity' => $item['quantity'],
                    'note' => trim($item['note'] ?? '') ?: null,
                    'ordered_by' => $staff,
                ]);
            }

            return $order;
        });
    }

    /** Take an item off the bill (wrong order, sold out). The row stays, with who did it. */
    public function remove(TableOrderItem $item, ?string $by): void
    {
        DB::transaction(function () use ($item, $by) {
            $item = TableOrderItem::lockForUpdate()->findOrFail($item->id);
            if ($item->sale_id) {
                throw ValidationException::withMessages(['item' => __('This item is already paid.')]);
            }
            $item->update(['removed_at' => $item->removed_at ?? now(), 'removed_by' => $item->removed_by ?? $by]);
            $this->closeIfDone($item->table_order_id);
        });
    }

    /**
     * Items were paid with this sale. Called inside the sale's transaction.
     *
     * @param  bool  $alreadyPaid  the money was taken earlier (CHIP, offline): never refuse
     */
    public function settle(array $itemIds, Sale $sale, bool $alreadyPaid): void
    {
        $items = TableOrderItem::whereIn('id', $itemIds)->whereNull('sale_id')->whereNull('removed_at')->lockForUpdate()->get();
        if (! $alreadyPaid) {
            if ($items->count() !== count(array_unique($itemIds))) {
                throw ValidationException::withMessages(['table_item_ids' => __('This table\'s order changed or was already paid. Open the table again.')]);
            }
            $sold = $sale->items()->get()->groupBy('product_id')->map->sum('quantity');
            foreach ($items->groupBy('product_id') as $productId => $ordered) {
                if ($ordered->sum('quantity') - ($sold[$productId] ?? 0) > 0.0001) {
                    throw ValidationException::withMessages(['table_item_ids' => __(':name: the quantity is less than the table ordered. Take it off the table\'s order first.', ['name' => $ordered[0]->name])]);
                }
            }
        }
        TableOrderItem::whereKey($items->modelKeys())->update(['sale_id' => $sale->id]);
        $items->pluck('table_order_id')->unique()->each(fn ($id) => $this->closeIfDone($id));
    }

    public function closeIfDone(string $orderId): void
    {
        $order = TableOrder::lockForUpdate()->find($orderId);
        if ($order?->status === 'open' && $order->items()->doesntExist()) {
            $order->update(['status' => 'closed', 'closed_at' => now()]);
        }
    }

    /**
     * What a table owes as it stands, with service charge and tax as the POS will charge them.
     *
     * @param  Collection<TableOrderItem>  $items
     */
    public function bill(Collection $items): array
    {
        $tax = Tax::current();
        $products = $tax['enabled'] ? Product::whereIn('id', $items->pluck('product_id'))->get() : collect();
        $rates = Tax::rates($products, $tax);
        $quote = Tax::quote($items->map(fn ($i) => [
            'amount' => round($i->quantity * $i->unit_price, 2),
            'rate' => $rates[$i->product_id] ?? (float) $tax['rate'],
        ]), 0, true, $tax);

        return [
            'subtotal' => $quote['subtotal'], 'service_charge' => $quote['service_charge'],
            'tax' => $tax['inclusive'] ? 0 : $quote['tax'], 'tax_name' => $tax['name'], 'total' => $quote['total'],
        ];
    }

    /** Stock that is not yet promised to an open table. Null = no limit. @return array<string,float|null> */
    public function left(): array
    {
        $unlimited = Product::where('is_active', '1')->where('track_stock', false)->where('is_bundle', false)->pluck('id');
        $left = $this->ledger->saleableMap();
        foreach (Product::where('is_active', '1')->pluck('id') as $id) {
            $left[$id] = array_key_exists($id, $left) ? $left[$id] : 0.0;
        }
        foreach ($unlimited as $id) {
            $left[$id] = null;
        }
        $open = TableOrderItem::whereNull('removed_at')->whereNull('sale_id')->selectRaw('product_id, SUM(quantity) as n')->groupBy('product_id')->pluck('n', 'product_id');
        foreach ($open as $id => $quantity) {
            if (isset($left[$id])) {
                $left[$id] = max(0, round($left[$id] - $quantity, 3));
            }
        }

        return $left;
    }

    /** On a menu "1 Unit" says nothing; other sizes do. */
    public static function label(Product $product): string
    {
        return strtolower((string) $product->product_unit) === 'unit' && (float) $product->product_num_of_measure <= 1
            ? $product->product_name
            : $product->displayName();
    }
}
