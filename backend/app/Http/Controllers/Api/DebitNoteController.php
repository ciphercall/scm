<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DebitNote;
use App\Services\CreditDebitNoteService;
use Illuminate\Http\Request;
use App\Http\Resources\DebitNoteResource;
use App\Models\SupplierInvoice;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

class DebitNoteController extends Controller
{
    public function __construct(private CreditDebitNoteService $service) {}

    public function index(Request $request)
    {
        $query = $this->debitNotesQuery();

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

        return DebitNoteResource::collection($query->latest()->paginate($limit));
    }

    public function store(Request $request)
    {
        $data = $request->validate([
        'vendorId'       => 'required|exists:vendors,id',
        'companyId'      => 'required|exists:companies,id',
        'invoiceId'      => 'nullable|exists:supplier_invoices,id',
        'debitNoteDate' => 'required|date',
        'reason'         => 'required',
        'amount'         => 'required|numeric',
        'taxAmount'      => 'nullable|numeric',
        'totalAmount'    => 'required|numeric',
        'balanceAmount'  => 'required|numeric',
        'paidAmount'  => 'nullable|numeric',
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

    $debitNote = $this->service->createDebitNote(
        array_merge($data, ['createdBy' => auth()->id()])
    );

    return (new DebitNoteResource($debitNote->load([
        'vendor',
        'company',
        'invoice',
        'creator',
    ])))
        ->response()
        ->setStatusCode(201);
    }

    
        public function show(DebitNote $debitNote)
{
    return new DebitNoteResource($debitNote->load([
        'vendor',
        'company',
        'invoice',
        'creator',
    ]));
}

    

    public function update(Request $request, DebitNote $debitNote)
    {
        $data = $request->validate([
        'vendorId'       => 'required|exists:vendors,id',
        'companyId'      => 'required|exists:companies,id',
        'invoiceId'      => 'nullable|exists:supplier_invoices,id',
        'debitNoteDate' => 'required|date',
        'reason'         => 'required',
        'amount'         => 'required|numeric',
        'taxAmount'      => 'nullable|numeric',
        'totalAmount'    => 'required|numeric',
        'balanceAmount'  => 'required|numeric',
         'paidAmount'  => 'nullable|numeric',
        'description'    => 'nullable|string',
        'attachments'    => 'nullable|file|mimes:jpg,jpeg,png,webp,pdf|max:10240',
    ]);

    if ($request->hasFile('attachments')) {
        $this->deleteAttachments($debitNote->attachments);
        $data['attachments'] = [$this->storeAttachment($request->file('attachments'))];
    }

    $debitNote->update($data);

    return new DebitNoteResource($debitNote->fresh()->load([
        'vendor',
        'company',
        'invoice',
        'creator',
    ]));
    }

    public function destroy(DebitNote $debitNote)
    {
        if (!$debitNote) {
            return response()->json(['message' => 'Debit Note not found'], 404);
        }

        $this->deleteAttachments($debitNote->attachments);
        $debitNote->delete();
        return response()->json([
            'message' => 'Debit Note deleted successfully',
        ],200);
    }

    // public function confirm(DebitNote $debitNote)
    // {
    //     $debitNote->confirm();
    //     return $debitNote;
    // }


    private function storeAttachment(UploadedFile $file): array
{
    // Get file info first
    $originalName = $file->getClientOriginalName();
    $mimeType = $file->getClientMimeType();
    $size = $file->getSize();
    $extension = $file->getClientOriginalExtension();

    $relativeDirectory = 'uploads/debit-notes';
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
    $debit = DebitNote::find($id);

    if (!$debit) {
        return response()->json(['message' => 'debit not found'], 404);
    }

    $debit->status = $request->status;
    $debit->save(); 

    return response()->json([
        'success' => true,
        'message' => 'debit status changed successfully',
        'data' => $debit,
    ], 200);
}

    private function debitNotesQuery()
    {
        return DebitNote::query()->with([
            'vendor',
            'company',
            'invoice',
            'creator',
        ]);
    }

}
