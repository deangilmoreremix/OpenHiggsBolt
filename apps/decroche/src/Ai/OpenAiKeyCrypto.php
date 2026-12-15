<?php

declare(strict_types=1);

namespace App\Ai;

/**
 * AES-256-GCM for the instance's OpenAI key. The payload is base64(nonce (12 bytes) . ciphertext . tag (16 bytes));
 * the key is the base64-decoded OPENAI_ENCRYPTION_KEY (32 bytes). Without it, nothing is encrypted and the
 * operations say why rather than writing a key that cannot be read back.
 */
final class OpenAiKeyCrypto
{
    private ?string $key = null;

    private ?string $error = null;

    public function __construct(?string $encodedKey)
    {
        $encodedKey = trim($encodedKey ?? '');
        if ('' === $encodedKey) {
            $this->error = 'OPENAI_ENCRYPTION_KEY is not set. Set it to the base64 of 32 bytes to save a key in settings.';

            return;
        }

        $key = base64_decode($encodedKey, true);
        if (false === $key || 32 !== \strlen($key)) {
            $this->error = 'OPENAI_ENCRYPTION_KEY must be the base64 of exactly 32 bytes.';

            return;
        }

        $this->key = $key;
    }

    public function isAvailable(): bool
    {
        return null !== $this->key;
    }

    public function error(): ?string
    {
        return $this->error;
    }

    public function encrypt(string $plain): string
    {
        $this->assertAvailable();

        $nonce = random_bytes(12);
        $tag = '';
        $ciphertext = openssl_encrypt($plain, 'aes-256-gcm', $this->key, OPENSSL_RAW_DATA, $nonce, $tag);
        if (false === $ciphertext) {
            throw new OpenAiKeyException('The OpenAI key could not be encrypted.');
        }

        return base64_encode($nonce.$ciphertext.$tag);
    }

    public function decrypt(string $encoded): string
    {
        $this->assertAvailable();

        $raw = base64_decode($encoded, true);
        if (false === $raw || \strlen($raw) < 12 + 16 + 1) {
            throw new OpenAiKeyException('The stored OpenAI key is not valid.');
        }

        $nonce = substr($raw, 0, 12);
        $tag = substr($raw, -16);
        $ciphertext = substr($raw, 12, -16);
        $plain = openssl_decrypt($ciphertext, 'aes-256-gcm', $this->key, OPENSSL_RAW_DATA, $nonce, $tag);
        if (false === $plain) {
            throw new OpenAiKeyException('The stored OpenAI key could not be read.');
        }

        return $plain;
    }

    private function assertAvailable(): void
    {
        if (null === $this->key) {
            throw new OpenAiKeyException($this->error ?? 'OPENAI_ENCRYPTION_KEY is not set.');
        }
    }
}