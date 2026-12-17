<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\CreditNoteResource;
use App\Models\CreditNote;
use App\Models\SupplierInvoice;
use App\Services\CreditDebitNoteService;
use Illuminate\Http\UploadedFile;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

class CreditNoteController extends Controller
{
    public function __construct(private CreditDebitNoteService $service) {}

//    public function index()
//     {
//         $creditNotes = CreditNote::with([
//             'vendor',
//             'company',
//             'invoice',
//             'grn',
//             'createdBy',
//             'approvedBy'
//         ])
//         ->latest()
//         ->paginate(20);

//         return CreditNoteResource::collection($creditNotes);
//     }


public function index(Request $request)
    {

        $query = $this->creditNotesQuery();

        if ($request->companyId) {
            $query->where('companyId', $request->companyId);
        }

        if ($request->status) {
            $query->where('status', $request->status);
        }

        if ($request->vendorId) {
            $query->where('vendorId', $request->vendorId);
        }

        $limit = min((int) $request->input('limit', 50), 500);
        return CreditNoteResource::collection($query->latest()->paginate($limit));
    }

    public function store(Request $request)
{
    $data = $request->validate([
        'vendorId'       => 'required|exists:vendors,id',
        'companyId'      => 'required|exists:companies,id',
        'invoiceId'      => 'nullable|exists:supplier_invoices,id',
        'grnId'          => 'nullable|exists:goods_receive_notes,id',
        'creditNoteDate' => 'required|date',
        'reason'         => 'required',
        'amount'         => 'required|numeric',
        'taxAmount'      => 'nullable|numeric',
        'totalAmount'    => 'required|numeric',
        'balanceAmount'  => 'required|numeric',
        'description'    => 'nullable|string',
        'attachments'    => 'nullable|file|mimes:jpg,jpeg,png,webp,pdf|max:10240',
    ]);
     $file = $request->file('attachments');

    if ($file && $file->isValid()) {
        // Use the instance to store the attachment
        $data['attachments'] = [$this->storeAttachment($file)];
    } else {
        unset($data['attachments']);
    }

    $creditNote = $this->service->createCreditNote(
        array_merge($data, ['createdBy' => auth()->id()])
    );

    return (new CreditNoteResource($creditNote->load([
        'vendor',
        'company',
        'invoice',
        'grn',
        'creator',
        'approver',
    ])))
        ->response()
        ->setStatusCode(201);
}

//    public function show(CreditNote $creditNote)
//     {
//         $creditNote->load([
//             'vendor',
//             'company',
//             'invoice',
//             'grn',
//             'createdBy',
//             'approvedBy'
//         ]);

//         return new CreditNoteResource($creditNote);
//     }

       public function show(CreditNote $creditNote)
{
    return new CreditNoteResource($creditNote->load([
        'vendor',
        'company',
        'invoice',
        'grn',
        'creator',
        'approver',
    ]));
}

   public function update(Request $request, CreditNote $creditNote)
{
    // 1. Validate only the fields that are permitted to be changed
    $data = $request->validate([
        'vendorId'       => 'required|exists:vendors,id',
        'companyId'      => 'required|exists:companies,id',
        'invoiceId'      => 'nullable|exists:supplier_invoices,id',
        'grnId'          => 'nullable|exists:goods_receive_notes,id',
        'creditNoteDate' => 'required|date',
        'reason'         => 'required',
        'amount'         => 'required|numeric',
        'taxAmount'      => 'nullable|numeric',
        'totalAmount'    => 'required|numeric',
        'balanceAmount'  => 'required|numeric',
        'description'    => 'nullable|string',
        'attachments'    => 'nullable|file|mimes:jpg,jpeg,png,webp,pdf|max:10240',
    ]);

    if ($request->hasFile('attachments')) {
        $this->deleteAttachments($creditNote->attachments);
        $data['attachments'] = [$this->storeAttachment($request->file('attachments'))];
    }

    $creditNote->update($data);

    return new CreditNoteResource($creditNote->fresh()->load([
        'vendor',
        'company',
        'invoice',
        'grn',
        'creator',
        'approver',
    ]));
}


    public function destroy($id)
    {
        $creditNote = CreditNote::find($id);

        if (!$creditNote) {
            return response()->json([
                'message' => 'Credit Note not found'
            ], 404);
        }

        $this->deleteAttachments($creditNote->attachments);
        $creditNote->delete();

        return response()->json([
            'message' => 'Credit Note deleted successfully'
        ], 200);
    }

    // public function confirm(CreditNote $creditNote)
    // {
    //     $creditNote->confirm();

    //     return new CreditNoteResource($creditNote);
    // }

    public function apply(Request $request, CreditNote $creditNote)
    {
        $request->validate([
            'invoiceId' => 'required|exists:supplier_invoices,id',
            'amount' => 'required|numeric|min:1'
        ]);

        $invoice = SupplierInvoice::findOrFail($request->invoiceId);

        $this->service->applyCreditNote(
            $creditNote,
            $invoice,
            $request->amount
        );

        return response()->json([
            'message' => 'Credit applied successfully',
            'data' => [
                'creditNote' => (new CreditNoteResource($creditNote->fresh()->load([
                    'vendor',
                    'company',
                    'invoice',
                    'grn',
                    'creator',
                    'approver',
                ])))->resolve(),
                'invoice' => $invoice->fresh(),
            ],
        ]);
    }

    private function creditNotesQuery()
    {
        return CreditNote::query()->with([
            'vendor',
            'company',
            'invoice',
            'grn',
            'creator',
            'approver',
        ]);
    }

   private function storeAttachment(UploadedFile $file): array
{
    // Get file info first
    $originalName = $file->getClientOriginalName();
    $mimeType = $file->getClientMimeType();
    $size = $file->getSize();
    $extension = $file->getClientOriginalExtension();

    $relativeDirectory = 'uploads/credit-notes';
    $absoluteDirectory = public_path($relativeDirectory);

    if (!File::exists($absoluteDirectory)) {
        File::makeDirectory($absoluteDirectory, 0777, true);
    }

    // Generate a unique filename
    $filename = now()->format('YmdHis') . '_' . Str::random(8) . '.' . $extension;
    $file->move($absoluteDirectory, $filename);

    $relativePath = $relativeDirectory . '/' . $filename;

    return [
        'name' => $originalName,
        'filename' => $filename,
        'path' => $relativePath,
        'url' => asset($relativePath),
        'mimeType' => $mimeType,
        'size' => $size,
    ];
}

    private function deleteAttachments(?array $attachments): void
    {
        if (empty($attachments)) {
            return;
        }

        foreach ($attachments as $attachment) {
            $relativePath = null;

            if (is_array($attachment)) {
                $relativePath = $attachment['path'] ?? null;
            } elseif (is_string($attachment)) {
                $relativePath = $attachment;
            }

            if (!$relativePath) {
                continue;
            }

            $absolutePath = public_path(ltrim($relativePath, '/\\'));

            if (File::exists($absolutePath)) {
                File::delete($absolutePath);
            }
        }
    }

    public function statusUpdate(Request $request, $id)
{
    $credit = CreditNote::find($id);

    if (!$credit) {
        return response()->json(['message' => 'credit not found'], 404);
    }

    $credit->status = $request->status;
    $credit->save(); 

    return response()->json([
        'success' => true,
        'message' => 'credit status changed successfully',
        'data' => $credit,
    ], 200);
}

}