<?php

namespace App\Services;

use App\Models\WriteOff;
use App\Models\Disposal;
use App\Models\Company;
use Illuminate\Support\Facades\DB;

class WriteOffService
{
    public function create(array $data): WriteOff
    {
        $data['writeOffNo'] = $this->generateWriteOffNo($data['company']);
        return WriteOff::create($data);
    }

   public function createFromDisposal(Disposal $disposal, int $userId): WriteOff
{
    return WriteOff::create([
        'writeOffNo'    => $this->generateWriteOffNo($disposal->companyId),
        'companyId'     => $disposal->companyId,
        'disposalId'    => $disposal->id,
        'writeOffType'  => 'product', 
        'writeOffDate'  => now(),
        'quantity'      => $disposal->totalQty,
        'bookValue'     => $disposal->originalValue,
        'recoveredValue'=> $disposal->recoveryValue,
        'writeOffAmount'=> $disposal->lossValue,
        'reason'        => $disposal->remarks ?? 'Write-off from disposal',
        'status'        => 'draft',
        'createdBy'     => $userId,
        'remarks'       => $disposal->remarks,
    ]);
}
    // public function update(WriteOff $writeOff, array $data): WriteOff
    // {
    //     $writeOff->update($data);
    //     return $writeOff;
    // }

    // public function delete(WriteOff $writeOff): bool
    // {
    //     return $writeOff->delete();
    // }

    
    public function update($id, array $data)
    {
        $woff = WriteOff::find($id);
        if (!$woff) {
            return false;
        }

        // For example, handling an approval update
        if (isset($data['status'])) {
            $woff->status = $data['status'];
            // if status = Approved, set appBy from authenticated user if you have auth
            // e.g., $woff->appBy = auth()->id();
            $woff->save();
        }

        return $woff->fresh('details');
    }

    public function delete($id)
    {
        $woff = WriteOff::find($id);
        if (!$woff) {
            return false;
        }
        $woff->delete();
        return true;
    }

    public function submit(WriteOff $writeOff): WriteOff
    {
        $writeOff->status = 'submitted';
        $writeOff->save();
        return $writeOff;
    }

    public function approve(WriteOff $writeOff, int $userId): WriteOff
    {
        $writeOff->status = 'approved';
        $writeOff->approvedBy = $userId;
        $writeOff->save();
        $this->createJournalEntry($writeOff);
        return $writeOff;
    }

    public function cancel(WriteOff $writeOff): WriteOff
    {
        $writeOff->status = 'cancelled';
        $writeOff->save();
        return $writeOff;
    }

       public function createJournalEntry(WriteOff $writeOff): void
    {
        // Business logic to interface with Accounting module
        // Dr. Loss on Inventory / Expense
        // Cr. Inventory Asset
        $writeOff->update(['isPosted' => true, 'status' => 'posted']);
    }

    public function getWriteOffReport(array $filters)
    {
        return WriteOff::filter($filters)->get();
    }

    public function generateWriteOffNo(int $companyId): string
{
$year = now()->format('y');   
    $month = now()->format('m');  

    $prefix = "WOFF-{$year}{$month}";

    $last = WriteOff::withTrashed()
        ->where('writeOffNo', 'like', "{$prefix}%")
        ->lockForUpdate()
        ->orderByDesc('id')
        ->first();

    $number = $last
        ? intval(substr($last->writeOffNo, strlen($prefix))) + 1
        : 1;

    return $prefix . $number;}
}