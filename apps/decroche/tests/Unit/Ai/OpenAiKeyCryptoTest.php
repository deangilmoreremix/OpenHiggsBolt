<?php

declare(strict_types=1);

namespace App\Tests\Unit\Ai;

use App\Ai\OpenAiKeyCrypto;
use App\Ai\OpenAiKeyException;
use PHPUnit\Framework\TestCase;

/**
 * AES-256-GCM: a key round-trips, tampered ciphertext is rejected, and a missing/invalid encryption key refuses
 * to work instead of writing something unreadable.
 */
final class OpenAiKeyCryptoTest extends TestCase
{
    public function testARoundTrips(): void
    {
        $crypto = new OpenAiKeyCrypto(base64_encode(random_bytes(32)));
        $key = 'sk-test-1234567890';

        $encrypted = $crypto->encrypt($key);

        self::assertNotSame($key, $encrypted);
        self::assertSame($key, $crypto->decrypt($encrypted));
    }

    public function testATamperedEnvelopeIsRejected(): void
    {
        $crypto = new OpenAiKeyCrypto(base64_encode(random_bytes(32)));
        $raw = base64_decode($crypto->encrypt('sk-test-1234567890'), true);
        $raw[\strlen($raw) - 1] = chr(ord($raw[\strlen($raw) - 1]) ^ 1);

        $this->expectException(OpenAiKeyException::class);
        $crypto->decrypt(base64_encode($raw));
    }

    public function testAMissingKeyIsUnavailableAndRefuses(): void
    {
        $crypto = new OpenAiKeyCrypto('');

        self::assertFalse($crypto->isAvailable());
        self::assertSame('OPENAI_ENCRYPTION_KEY is not set. Set it to the base64 of 32 bytes to save a key in settings.', $crypto->error());

        $this->expectException(OpenAiKeyException::class);
        $crypto->encrypt('sk-test-1234567890');
    }

    public function testAnInvalidKeyIsUnavailableAndRefuses(): void
    {
        $crypto = new OpenAiKeyCrypto(base64_encode('not-32-bytes'));

        self::assertFalse($crypto->isAvailable());
        self::assertSame('OPENAI_ENCRYPTION_KEY must be the base64 of exactly 32 bytes.', $crypto->error());

        $this->expectException(OpenAiKeyException::class);
        $crypto->decrypt('whatever');
    }
}