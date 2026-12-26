<?php

namespace App\Http\Controllers\Company;

use App\Http\Controllers\Controller;
use App\Models\SubscriptionInvoice;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Manual payment: the owner uploads the transfer slip for a bill; the master admin
 * checks it and marks the bill paid. Stored privately; only the company owner and
 * master admins can view it.
 */
class BillingProofController extends Controller
{
    public function store(Request $request, SubscriptionInvoice $invoice): RedirectResponse
    {
        $this->authorizeView($request, $invoice, ownerOnly: true);
        if ($invoice->status !== 'unpaid') {
            throw ValidationException::withMessages(['proof' => __('Bill :number is already :status.', ['number' => $invoice->number, 'status' => __($invoice->status)])]);
        }

        $request->validate(
            ['proof' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:8192']],
            [
                'proof.required' => __('Choose a photo or PDF of your payment.'),
                'proof.mimes' => __('The payment proof must be a JPG, PNG, WEBP or PDF file.'),
                'proof.max' => __('The payment proof must be 8 MB or smaller.'),
                'proof.uploaded' => __('The file could not be uploaded. It may be too large.'),
            ],
        );

        $file = $request->file('proof');
        $path = $file->storeAs('subscription-proofs/'.$invoice->company_id, Str::uuid().'.'.($file->extension() ?: 'jpg'), SubscriptionInvoice::PROOF_DISK);
        if (! $path) {
            throw ValidationException::withMessages(['proof' => __('The file could not be saved on the server.')]);
        }

        $invoice->deleteProofFile(); // replacing an earlier upload
        $invoice->update(['proof_path' => $path, 'proof_uploaded_at' => now()]);

        return back()->with(['type' => 'success', 'message' => __('Payment proof sent for :number. Your subscription is updated once it is checked.', ['number' => $invoice->number])]);
    }

    public function show(Request $request, SubscriptionInvoice $invoice): BinaryFileResponse
    {
        $this->authorizeView($request, $invoice);
        abort_unless($invoice->proof_path, 404);

        $disk = Storage::disk(SubscriptionInvoice::PROOF_DISK);
        abort_unless($disk->exists($invoice->proof_path), 404, __('The payment proof file is missing.'));

        return response()->file($disk->path($invoice->proof_path), ['Cache-Control' => 'private, max-age=86400']);
    }

    private function authorizeView(Request $request, SubscriptionInvoice $invoice, bool $ownerOnly = false): void
    {
        $user = $request->user();
        $isOwner = $user->isOwner() && $user->company_id === $invoice->company_id;
        abort_unless($isOwner || (! $ownerOnly && $user->is_master_admin), 404);
    }
}
