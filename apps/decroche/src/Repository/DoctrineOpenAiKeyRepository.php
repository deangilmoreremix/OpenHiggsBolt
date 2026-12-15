<?php

declare(strict_types=1);

namespace App\Repository;

use App\Entity\OpenAiKeySetting;
use Doctrine\ORM\EntityManagerInterface;

/**
 * The one key-setting row: id 1, created on the first save and deleted by Clear.
 */
final class DoctrineOpenAiKeyRepository implements OpenAiKeyRepository
{
    public function __construct(private EntityManagerInterface $em)
    {
    }

    public function findEncrypted(): ?string
    {
        $setting = $this->em->find(OpenAiKeySetting::class, 1);

        return null === $setting ? null : $setting->encryptedKey();
    }

    public function saveEncrypted(string $encrypted): void
    {
        $setting = $this->em->find(OpenAiKeySetting::class, 1) ?? new OpenAiKeySetting();
        $setting->store($encrypted);
        $this->em->persist($setting);
        $this->em->flush();
    }

    public function clear(): void
    {
        $setting = $this->em->find(OpenAiKeySetting::class, 1);
        if (null === $setting) {
            return;
        }

        $this->em->remove($setting);
        $this->em->flush();
    }
}