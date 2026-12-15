<?php

declare(strict_types=1);

namespace App\Repository;

/**
 * The instance's single OpenAI key, as its encrypted form. The settings page saves or clears the one row (id 1).
 */
interface OpenAiKeyRepository
{
    public function findEncrypted(): ?string;

    public function saveEncrypted(string $encrypted): void;

    public function clear(): void;
}