<?php

declare(strict_types=1);

namespace App\Tests\Unit\Ai;

use App\Ai\OpenAiKeyCrypto;
use App\Ai\OpenAiKeyException;
use App\Ai\OpenAiKeyResolver;
use App\Repository\OpenAiKeyRepository;
use PHPUnit\Framework\TestCase;
use Psr\Log\NullLogger;

/**
 * Precedence and the settings operations: a stored key beats AI_API_KEY, an empty instance falls back to it, and
 * save encrypts (and clears deletes).
 */
final class OpenAiKeyResolverTest extends TestCase
{
    private OpenAiKeyCrypto $crypto;

    protected function setUp(): void
    {
        $this->crypto = new OpenAiKeyCrypto(base64_encode(random_bytes(32)));
    }

    public function testAStoredKeyOverridesTheEnvKey(): void
    {
        $resolver = $this->resolver($this->crypto->encrypt('sk-stored-1234567890'), 'sk-env-0987654321');

        self::assertSame('sk-stored-1234567890', $resolver->effective());
    }

    public function testNoStoredKeyFallsBackToTheEnvKey(): void
    {
        $resolver = $this->resolver(null, 'sk-env-0987654321');

        self::assertSame('sk-env-0987654321', $resolver->effective());
        self::assertNull($resolver->stored());
        self::assertNull($resolver->masked());
        self::assertFalse($resolver->hasStored());
    }

    public function testNeitherKeySetReturnsNull(): void
    {
        self::assertNull($this->resolver(null, '')->effective());
    }

    public function testAnUnreadableStoredKeyFallsBackToTheEnvKey(): void
    {
        $other = new OpenAiKeyCrypto(base64_encode(random_bytes(32)));
        $resolver = new OpenAiKeyResolver(
            $this->repository($other->encrypt('sk-stored-1234567890')),
            $this->crypto,
            'sk-env-0987654321',
            new NullLogger(),
        );

        self::assertSame('sk-env-0987654321', $resolver->effective());
        self::assertNull($resolver->stored());
        self::assertTrue($resolver->hasStored(), 'The row is there; only its ciphertext is unreadable.');
    }

    public function testSaveEncryptsAndStripsWhitespaceAndQuotes(): void
    {
        $repository = $this->repository(null);
        $resolver = new OpenAiKeyResolver($repository, $this->crypto, 'sk-env-0987654321', new NullLogger());
        $key = 'sk-new-1234567890';

        $resolver->save("  \"{$key}\"  ");

        $encrypted = $repository->findEncrypted();
        self::assertNotNull($encrypted);
        self::assertStringNotContainsString($key, $encrypted);
        self::assertSame($key, $this->crypto->decrypt($encrypted));
        self::assertSame($key, $resolver->stored());
        self::assertSame(\strlen($key) - 4, \substr_count($resolver->masked(), '•'));
        self::assertSame(\substr($key, -4), \substr($resolver->masked(), -4));
    }

    public function testSaveRejectsTooShortKeys(): void
    {
        $resolver = $this->resolver(null, 'sk-env-0987654321');

        $this->expectException(OpenAiKeyException::class);
        $resolver->save(' short ');
    }

    public function testClearRemovesTheRow(): void
    {
        $repository = $this->repository($this->crypto->encrypt('sk-stored-1234567890'));
        $resolver = new OpenAiKeyResolver($repository, $this->crypto, 'sk-env-0987654321', new NullLogger());

        $resolver->clear();

        self::assertNull($repository->findEncrypted());
        self::assertSame('sk-env-0987654321', $resolver->effective());
    }

    private function repository(?string $encrypted): OpenAiKeyRepository
    {
        return new class($encrypted) implements OpenAiKeyRepository {
            public function __construct(private ?string $encrypted)
            {
            }

            public function findEncrypted(): ?string
            {
                return $this->encrypted;
            }

            public function saveEncrypted(string $encrypted): void
            {
                $this->encrypted = $encrypted;
            }

            public function clear(): void
            {
                $this->encrypted = null;
            }
        };
    }

    private function resolver(?string $encrypted, string $envKey): OpenAiKeyResolver
    {
        return new OpenAiKeyResolver($this->repository($encrypted), $this->crypto, $envKey, new NullLogger());
    }
}