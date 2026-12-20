<?php

namespace App\Http\Controllers;

use App\Chip\ChipException;
use App\Chip\ChipService;
use App\Models\ChipPayment;
use App\Services\SaleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** DuitNow QR at the POS (website and phone app), paid through the merchant's CHIP account. */
class ChipPaymentController extends Controller
{
    public function __construct(private ChipService $chip) {}

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate(SaleService::rules(fromTable: $request->filled('table_item_ids')), [], SaleService::attributes());

        return response()->json(['payment' => $this->chip->start($data)->toPosArray()], 201);
    }

    /** The POS asks this every few seconds while the customer pays. */
    public function show(ChipPayment $payment): JsonResponse
    {
        return $this->answer($payment, fn () => $this->chip->refresh($payment));
    }

    public function cancel(ChipPayment $payment): JsonResponse
    {
        return $this->answer($payment, fn () => $this->chip->cancel($payment));
    }

    /** Called by CHIP after the customer paid. It tries again for a day and a half when this fails. */
    public function callback(Request $request, string $payment): Response
    {
        $payment = ChipPayment::withoutGlobalScope('store')->findOrFail($payment);
        abort_unless($this->chip->isSigned($payment, $request->getContent(), (string) $request->header('X-Signature')), 401);

        $purchase = json_decode($request->getContent(), true);
        abort_unless(is_array($purchase), 400);
        try {
            $payment = $this->chip->settle($payment, $purchase);
        } catch (ChipException $e) {
            report($e);
            abort(422);
        }
        abort_if($payment->status === 'paid' && ! $payment->sale_id, 500);

        return response('OK');
    }

    private function answer(ChipPayment $payment, callable $ask): JsonResponse
    {
        $problem = null;
        try {
            $payment = $ask();
        } catch (ChipException $e) {
            $problem = $e->getMessage();
        }

        return response()->json(['payment' => $payment->toPosArray(), 'problem' => $problem]);
    }
}
