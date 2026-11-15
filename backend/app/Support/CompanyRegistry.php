<?php

namespace App\Support;

/**
 * The server's company registry (slug → database), written atomically under
 * an exclusive lock. Entries with a "status" of "migrating" are published but
 * not yet accessible: conversions publish before their final central commit
 * and gate access on the committed state.
 */
class CompanyRegistry
{
    /** @return array<int, array{slug: string, name: string, status?: string, migration?: string}> */
    public static function all(): array
    {
        $path = config('erp.companies_registry');
        if (! is_file($path)) {
            return [];
        }
        $data = json_decode((string) file_get_contents($path), true);

        return is_array($data) ? array_values(array_filter($data, 'is_array')) : [];
    }

    /** @return array<int, array{slug: string, name: string}> */
    public static function active(): array
    {
        return array_values(array_filter(self::all(), fn (array $company) => ($company['status'] ?? 'active') === 'active'));
    }

    public static function entry(string $slug): ?array
    {
        foreach (self::all() as $company) {
            if (($company['slug'] ?? null) === $slug) {
                return $company;
            }
        }

        return null;
    }

    /** Add or replace one entry. Other entries are preserved exactly. */
    public static function put(array $entry): void
    {
        self::mutate(function (array $companies) use ($entry) {
            $companies = array_values(array_filter($companies, fn ($company) => ($company['slug'] ?? null) !== $entry['slug']));
            $companies[] = $entry;

            return $companies;
        });
    }

    public static function forget(string $slug): void
    {
        self::mutate(fn (array $companies) => array_values(array_filter($companies, fn ($company) => ($company['slug'] ?? null) !== $slug)));
    }

    private static function mutate(callable $change): void
    {
        $path = config('erp.companies_registry');
        if (! is_dir(dirname($path)) && ! @mkdir(dirname($path), 0750, true) && ! is_dir(dirname($path))) {
            throw new \RuntimeException('Cannot create the company registry folder.');
        }
        $lock = fopen($path.'.lock', 'c');
        if (! $lock || ! flock($lock, LOCK_EX)) {
            throw new \RuntimeException('Cannot lock the company registry.');
        }
        try {
            if (is_file($path) && ! is_array(json_decode(file_get_contents($path), true, 512, JSON_THROW_ON_ERROR))) {
                throw new \RuntimeException('The company registry is invalid. Restore it before changing companies.');
            }
            $companies = $change(self::all());
            $temporary = tempnam(dirname($path), '.company-registry-');
            if ($temporary === false || file_put_contents($temporary, json_encode(array_values($companies), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)) === false || ! rename($temporary, $path)) {
                throw new \RuntimeException('Cannot publish the company registry.');
            }
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }
}
