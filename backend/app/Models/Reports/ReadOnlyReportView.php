<?php

namespace App\Models\Reports;

trait ReadOnlyReportView
{
    public function save(array $options = [])
    {
        throw new \RuntimeException(
            'This model is backed by a read-only database view.'
        );
    }

    public function delete()
    {
        throw new \RuntimeException(
            'This model is backed by a read-only database view.'
        );
    }
}