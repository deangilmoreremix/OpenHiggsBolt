<?php

declare(strict_types=1);

namespace App\Ai;

use App\Repository\OpenAiKeyRepository;
use Psr\Log\LoggerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * The OpenAI key a model call must use: the one stored for the current customer (encrypted), or
 * AI_API_KEY only in platform mode.
 *
 * Modes:
 *  - byok:    customer-supplied key only; AI_API_KEY is never used as a fallback.
 *  - platform: AI_API_KEY (server-side provider key) is required and used.
 *  - disabled: no provider requests at all.
 *
 * Missing, invalid, unreadable, deleted or expired credentials in BYOK mode must not
 * silently fall back to the platform key — that would create unauthorized platform costs.
 */
final class OpenAiKeyResolver
{
    public function __construct(
        private OpenAiKeyRepository $repository,
        private OpenAiKeyCrypto $crypto,
        #[Autowire(env: 'AI_PROVIDER_MODE')]
        private string $providerMode,
        #[Autowire(env: 'AI_API_KEY')]
        private string $envKey,
        private LoggerInterface $logger,
    ) {
    }

    public function effective(?string $customerId = null): ?string
    {
        $mode = \strtolower((string) $this->providerMode);

        if ('disabled' === $mode) {
            return null;
        }

        $encrypted = $this->repository->findEncrypted($customerId);
        if (null !== $encrypted) {
            try {
                $key = $this->crypto->decrypt($encrypted);
                if ('' !== $key) {
                    return $key;
                }
            } catch (OpenAiKeyException $e) {
                $this->logger->error('The stored OpenAI key cannot be read; it will not be used.', [
                    'exception' => $e,
                ]);
            }
        }

        if ('byok' === $mode) {
            // Never fall back to the platform key in BYOK mode: missing or unreadable customer
            // credentials must disable the AI action, not create platform costs.
            $this->logger->debug('No customer OpenAI key configured; AI actions disabled in BYOK mode.');

            return null;
        }

        // platform mode (and any unrecognised mode): use the environment key.
        return '' === $this->envKey ? null : $this->envKey;
    }

    /**
     * The stored key in plain, for the "Show" action (never for a model call). Null when absent
     * or unreadable.
     */
    public function stored(?string $customerId = null): ?string
    {
        $encrypted = $this->repository->findEncrypted($customerId);
        if (null === $encrypted) {
            return null;
        }

        try {
            return $this->crypto->decrypt($encrypted);
        } catch (OpenAiKeyException $e) {
            $this->logger->error('The stored OpenAI key cannot be read.', [
                'exception' => $e,
            ]);

            return null;
        }
    }

    /**
     * The current key masked for the input's placeholder: the same length, all but the last four
     * characters hidden.
     */
    public function masked(?string $customerId = null): ?string
    {
        $key = $this->stored($customerId);
        if (null === $key) {
            return null;
        }

        return str_repeat('•', \max(0, \strlen($key) - 4)).\substr($key, -4);
    }

    public function hasStored(?string $customerId = null): bool
    {
        return null !== $this->repository->findEncrypted($customerId);
    }

    public function save(string $raw, ?string $customerId = null): void
    {
        $key = trim($raw, " \t\n\r\"'");
        if (\strlen($key) < 8) {
            throw new OpenAiKeyException('The OpenAI key must be at least 8 characters long.');
        }
        if (null !== $this->crypto->error()) {
            throw new OpenAiKeyException($this->crypto->error());
        }

        $this->repository->saveEncrypted($this->crypto->encrypt($key), $customerId);
    }

    public function clear(?string $customerId = null): void
    {
        $this->repository->clear($customerId);
    }

    public function encryptionError(): ?string
    {
        return $this->crypto->error();
    }

    public function providerMode(): string
    {
        return (string) $this->providerMode;
    }
}
