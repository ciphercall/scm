<?php

namespace App\Support;

use App\Models\Sector;
use Illuminate\Support\Collection;

class SectorNameResolver
{
    /**
     * @param  array<string, int>  $manualMap  tab name => sector id
     * @return array{resolved: array<string, Sector>, errors: list<string>}
     */
    public function resolveTabs(array $tabNames, array $manualMap = []): array
    {
        $sectors = Sector::query()
            ->whereNull('deleted_at')
            ->get(['id', 'name', 'companyId']);

        $resolved = [];
        $errors = [];

        foreach ($tabNames as $tab) {
            $tab = trim($tab);
            if ($tab === '') {
                continue;
            }

            if (isset($manualMap[$tab])) {
                $sector = $sectors->firstWhere('id', $manualMap[$tab]);
                if (! $sector) {
                    $errors[] = "Manual sector id {$manualMap[$tab]} not found for tab \"{$tab}\"";

                    continue;
                }
                $resolved[$tab] = $sector;

                continue;
            }

            $exact = $sectors->first(
                static fn (Sector $s) => mb_strtolower(trim($s->name)) === mb_strtolower($tab)
            );
            if ($exact) {
                $resolved[$tab] = $exact;

                continue;
            }

            $pick = $this->pickSectorForTab($tab, $sectors);
            if ($pick['sector'] === null) {
                $errors[] = $pick['message'];

                continue;
            }

            $resolved[$tab] = $pick['sector'];
        }

        return ['resolved' => $resolved, 'errors' => $errors];
    }

    /**
     * @return array{sector: ?Sector, message: string, scores: list<array{id: int, name: string, score: int}>}
     */
    public function pickSectorForTab(string $tabName, Collection $sectors): array
    {
        $rangeDigits = $this->extractRangeDigits($tabName);
        if ($rangeDigits === null) {
            $normalizedTab = $this->normalizeSectorKey($tabName);
            foreach ($sectors as $sector) {
                if ($this->normalizeSectorKey((string) $sector->name) === $normalizedTab) {
                    return [
                        'sector' => $sector,
                        'message' => "Tab \"{$tabName}\" → sector id={$sector->id} name=\"{$sector->name}\" (normalized exact)",
                        'scores' => [],
                    ];
                }
            }

            return [
                'sector' => null,
                'message' => "Tab \"{$tabName}\" has no numeric range token and no exact sector name match",
                'scores' => [],
            ];
        }

        $scored = [];
        foreach ($sectors as $sector) {
            $score = $this->scoreSectorName((string) $sector->name, $rangeDigits);
            if ($score > 0) {
                $scored[] = [
                    'id' => (int) $sector->id,
                    'name' => (string) $sector->name,
                    'score' => $score,
                    'sector' => $sector,
                ];
            }
        }

        usort($scored, static fn (array $a, array $b) => $b['score'] <=> $a['score'] ?: strcmp($a['name'], $b['name']));

        $scores = array_map(
            static fn (array $row) => ['id' => $row['id'], 'name' => $row['name'], 'score' => $row['score']],
            $scored
        );

        if ($scored === []) {
            return [
                'sector' => null,
                'message' => "No sector candidates for tab \"{$tabName}\" (range digits {$rangeDigits})",
                'scores' => [],
            ];
        }

        $topScore = $scored[0]['score'];
        if ($topScore < 10) {
            return [
                'sector' => null,
                'message' => "Tab \"{$tabName}\" best score {$topScore} < 10 (range match required)",
                'scores' => $scores,
            ];
        }

        $ties = array_filter($scored, static fn (array $row) => $row['score'] === $topScore);
        if (count($ties) > 1) {
            return [
                'sector' => null,
                'message' => "Ambiguous sector for tab \"{$tabName}\" at score {$topScore}",
                'scores' => $scores,
            ];
        }

        return [
            'sector' => $scored[0]['sector'],
            'message' => "Tab \"{$tabName}\" → sector id={$scored[0]['id']} name=\"{$scored[0]['name']}\" (score={$topScore})",
            'scores' => $scores,
        ];
    }

    public function normalizeSectorKey(string $value): string
    {
        $value = mb_strtolower(trim($value));
        $value = preg_replace('/\b(shade|shad|sheed|shed)\b/u', 'shed', $value) ?? $value;

        return preg_replace('/[^a-z0-9]/u', '', $value) ?? '';
    }

    public function extractRangeDigits(string $value): ?string
    {
        if (preg_match('/(\d+)\s*[-–]\s*(\d+)/u', $value, $matches)) {
            return $matches[1].$matches[2];
        }

        return null;
    }

    private function scoreSectorName(string $sectorName, string $rangeDigits): int
    {
        $normalized = $this->normalizeSectorKey($sectorName);
        if ($normalized === '') {
            return 0;
        }

        $score = 0;
        if (str_contains($normalized, $rangeDigits)) {
            $score += 10;
        }
        if (str_contains($normalized, 'shed')) {
            $score += 5;
        }
        if (str_contains($normalized, 'store')) {
            $score += 2;
        }
        if (str_contains($normalized, 'depot')) {
            $score += 2;
        }
        if (str_contains($normalized, 'farm')) {
            $score += 1;
        }

        return $score;
    }

    /**
     * @return array<string, int>
     */
    public function parseSectorMapOption(string $raw): array
    {
        $map = [];
        foreach (explode(';', $raw) as $pair) {
            $pair = trim($pair);
            if ($pair === '' || ! str_contains($pair, '=')) {
                continue;
            }
            [$tab, $id] = array_map('trim', explode('=', $pair, 2));
            if ($tab !== '' && $id !== '' && ctype_digit($id)) {
                $map[$tab] = (int) $id;
            }
        }

        return $map;
    }
}
