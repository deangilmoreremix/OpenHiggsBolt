<?php

declare(strict_types=1);

namespace App\Ai;

use App\Repository\OpenAiKeyRepository;
use Psr\Log\LoggerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * The OpenAI key a model call must use: the one stored in settings (encrypted), or AI_API_KEY when there is none.
 * A stored key that cannot be read is logged and AI_API_KEY is used instead, so an instance keeps working.
 */
final class OpenAiKeyResolver
{
    public function __construct(
        private OpenAiKeyRepository $repository,
        private OpenAiKeyCrypto $crypto,
        #[Autowire(env: 'AI_API_KEY')]
        private string $envKey,
        private LoggerInterface $logger,
    ) {
    }

    public function effective(): ?string
    {
        $encrypted = $this->repository->findEncrypted();
        if (null === $encrypted) {
            return '' === $this->envKey ? null : $this->envKey;
        }

        try {
            $key = $this->crypto->decrypt($encrypted);
        } catch (OpenAiKeyException $e) {
            $this->logger->error('The stored OpenAI key cannot be read; using AI_API_KEY instead.', ['exception' => $e]);

            return '' === $this->envKey ? null : $this->envKey;
        }

        return '' === $key ? ($this->envKey === '' ? null : $this->envKey) : $key;
    }

    /**
     * The stored key in plain, for the "Show" action (never for a model call). Null when absent or unreadable.
     */
    public function stored(): ?string
    {
        $encrypted = $this->repository->findEncrypted();
        if (null === $encrypted) {
            return null;
        }

        try {
            return $this->crypto->decrypt($encrypted);
        } catch (OpenAiKeyException $e) {
            $this->logger->error('The stored OpenAI key cannot be read.', ['exception' => $e]);

            return null;
        }
    }

    /**
     * The current key masked for the input's placeholder: the same length, all but the last four characters hidden.
     */
    public function masked(): ?string
    {
        $key = $this->stored();
        if (null === $key) {
            return null;
        }

        return str_repeat('•', \max(0, \strlen($key) - 4)).\substr($key, -4);
    }

    public function hasStored(): bool
    {
        return null !== $this->repository->findEncrypted();
    }

    public function save(string $raw): void
    {
        $key = trim($raw, " \t\n\r\"'");
        if (\strlen($key) < 8) {
            throw new OpenAiKeyException('The OpenAI key must be at least 8 characters long.');
        }
        if (null !== $this->crypto->error()) {
            throw new OpenAiKeyException($this->crypto->error());
        }

        $this->repository->saveEncrypted($this->crypto->encrypt($key));
    }

    public function clear(): void
    {
        $this->repository->clear();
    }

    public function encryptionError(): ?string
    {
        return $this->crypto->error();
    }
}