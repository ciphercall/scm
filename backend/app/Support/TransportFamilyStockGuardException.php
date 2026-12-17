<?php

namespace App\Support;

use RuntimeException;

/**
 * Thrown by TransportFamilyStockImporter::apply() when the preflight guard
 * refuses to touch the database. The blocker list is the same human-readable
 * list the preflight report carries.
 */
class TransportFamilyStockGuardException extends RuntimeException
{
    /** @var list<string> */
    private array $blockers;

    /**
     * @param  list<string>  $blockers
     */
    public function __construct(array $blockers, string $message = 'Transport/Family stock import guard failed.')
    {
        $this->blockers = array_values(array_map(
            static fn ($blocker): string => (string) $blocker,
            $blockers
        ));

        parent::__construct($message);
    }

    /**
     * @return list<string>
     */
    public function blockers(): array
    {
        return $this->blockers;
    }
}
