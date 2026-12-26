<?php

namespace App\Http\Controllers;

use App\Models\DiningTable;
use App\Models\TableOrder;
use App\Models\TableOrderItem;
use App\Services\TableOrderService;
use App\Support\PosLock;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Tables at the POS (website and phone app): take orders, serve, and load the bill. Payment is a normal sale. */
class PosTableController extends Controller
{
    public function __construct(private TableOrderService $orders) {}

    public function index(): JsonResponse
    {
        $open = TableOrder::with('items')->where('status', 'open')->get()->keyBy('dining_table_id');

        return response()->json(['tables' => DiningTable::inOrder()->map(function (DiningTable $table) use ($open) {
            $items = $open->get($table->id)?->items ?? collect();

            return [
                'id' => $table->id,
                'name' => $table->name,
                'opened_at' => $items->min('created_at')?->toIso8601String(),
                'total' => $items->isEmpty() ? 0 : $this->orders->bill($items)['total'],
                'to_serve' => $items->whereNull('served_at')->count(),
                // So the POS can tell staff about a new order by QR code.
                'last_qr_order' => $items->whereNull('ordered_by')->max('created_at')?->toIso8601String(),
                'items' => $items->map(fn ($i) => $i->only(['id', 'product_id', 'name', 'unit_price', 'quantity', 'note', 'ordered_by'])
                    + ['served' => $i->served_at !== null, 'ordered_at' => $i->created_at->toIso8601String()])->values(),
            ];
        })]);
    }

    /** A waiter sends an order: no payment yet. */
    public function order(Request $request, DiningTable $table): JsonResponse
    {
        $data = $request->validate([
            'batch' => ['required', 'uuid'],
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.product_id' => ['required', 'string'],
            'items.*.quantity' => ['required', 'numeric', 'min:0.001', 'max:9999'],
            'items.*.unit_price' => ['required', 'numeric', 'min:0'],
            'items.*.note' => ['nullable', 'string', 'max:200'],
        ]);
        $this->orders->add($table, $data['items'], $data['batch'], PosLock::recordedBy()?->name ?? 'Staff');

        return response()->json(['message' => __('Order added for table :name.', ['name' => $table->name])], 201);
    }

    public function serve(Request $request, TableOrderItem $item): JsonResponse
    {
        $item->update(['served_at' => $request->boolean('served') ? now() : null]);

        return response()->json(['ok' => true]);
    }

    public function remove(TableOrderItem $item): JsonResponse
    {
        $this->orders->remove($item, PosLock::recordedBy()?->name);

        return response()->json(['ok' => true]);
    }
}
