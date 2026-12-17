<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserDataAccess extends Model
{
    /** @use HasFactory<\Database\Factories\UserDataAccessFactory> */
    use HasFactory;

    protected $table = 'user_data_access';

    protected $guarded = ['id'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'userId');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function getAccessEntity(): ?Model
    {
        return match ($this->accessType) {
            'sector' => Sector::query()->find($this->accessId),
            'zone' => Zone::query()->find($this->accessId),
            'company' => Company::query()->find($this->accessId),
            'project' => Project::query()->find($this->accessId),
            default => null,
        };
    }
}
