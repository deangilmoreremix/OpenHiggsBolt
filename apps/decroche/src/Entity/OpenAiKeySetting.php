<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/**
 * The instance's OpenAI key, encrypted at rest. One row (id 1): the settings page saves over it or deletes it.
 */
#[ORM\Entity]
#[ORM\Table(name: 'openai_key_settings')]
class OpenAiKeySetting
{
    #[ORM\Id]
    #[ORM\Column(type: 'integer')]
    private int $id = 1;

    #[ORM\Column(type: Types::TEXT)]
    private string $encryptedKey = '';

    #[ORM\Column(type: Types::DATETIME_IMMUTABLE)]
    private \DateTimeImmutable $updatedAt;

    public function __construct()
    {
        $this->updatedAt = new \DateTimeImmutable();
    }

    public function encryptedKey(): string
    {
        return $this->encryptedKey;
    }

    public function store(string $encryptedKey): void
    {
        $this->encryptedKey = $encryptedKey;
        $this->updatedAt = new \DateTimeImmutable();
    }
}