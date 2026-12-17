<?php

namespace App\Models\Reports;

use Illuminate\Database\Eloquent\Model;

class MaterialIssueAuthorizationView extends Model
{
    use ReadOnlyReportView;
    protected $table = 'material_issue_authorization_view';
    public $timestamps = false;
    protected $guarded = [];
}
