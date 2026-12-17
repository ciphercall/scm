<?php

namespace App\Http\Resources\Concerns;

trait ExposesUserAttribution
{
    /**
     * @return array{id:int|string,name:string,username:?string}|null
     */
    protected function attributionUser(?object $user): ?array
    {
        if (! $user) {
            return null;
        }

        return [
            'id' => $user->id,
            'name' => $user->name ?? $user->username ?? '',
            'username' => $user->username ?? null,
        ];
    }

    /**
     * Standard creator/updater/submitter/approver payload for ScmAttributionCell.
     *
     * @return array<string, mixed>
     */
    protected function attributionPayload(): array
    {
        return [
            'creator' => $this->whenLoaded('creator', fn () => $this->attributionUser($this->creator)),
            'updater' => $this->whenLoaded('updater', fn () => $this->attributionUser($this->updater)),
            'submitter' => $this->whenLoaded('submitter', fn () => $this->attributionUser($this->submitter)),
            'approver' => $this->whenLoaded('approver', fn () => $this->attributionUser($this->approver)),
        ];
    }

    /**
     * Legacy crBy/appBy models often load createdBy/approvedBy relation names.
     *
     * @return array<string, mixed>
     */
    protected function legacyAttributionPayload(): array
    {
        $creator = null;
        if ($this->resource->relationLoaded('creator')) {
            $creator = $this->attributionUser($this->creator);
        } elseif ($this->resource->relationLoaded('createdBy')) {
            $creator = $this->attributionUser($this->createdBy);
        }

        $approver = null;
        if ($this->resource->relationLoaded('approver')) {
            $approver = $this->attributionUser($this->approver);
        } elseif ($this->resource->relationLoaded('approvedBy')) {
            $approver = $this->attributionUser($this->approvedBy);
        }

        $updater = $this->resource->relationLoaded('updater')
            ? $this->attributionUser($this->updater)
            : null;

        $submitter = $this->resource->relationLoaded('submitter')
            ? $this->attributionUser($this->submitter)
            : null;

        return [
            'creator' => $creator,
            'updater' => $updater,
            'submitter' => $submitter,
            'approver' => $approver,
        ];
    }
}
