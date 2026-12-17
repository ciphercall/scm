<?php

namespace App\Support;

class ProductLegacyIdParser
{
    public static function extractOldProductIdFromDescription(?string $description): string
    {
        if ($description === null || trim($description) === '') {
            return '';
        }
        if (preg_match('/Old Product ID:\s*([^\r\n;]+)/i', $description, $match)) {
            return trim($match[1]);
        }

        return '';
    }

    public static function extractSuggestedCodeFromDescription(?string $description): string
    {
        if ($description === null || trim($description) === '') {
            return '';
        }
        if (preg_match('/Suggested Product Code:\s*([^\r\n;]+)/i', $description, $match)) {
            return trim($match[1]);
        }

        return '';
    }

    public static function resolveOldProductId(?string $columnValue, ?string $description): string
    {
        $column = trim((string) $columnValue);
        if ($column !== '') {
            return $column;
        }

        return self::extractOldProductIdFromDescription($description);
    }
}
