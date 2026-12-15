<?php

declare(strict_types=1);

namespace App\Ai;

use Symfony\Contracts\HttpClient\HttpClientInterface;
use Symfony\Contracts\HttpClient\ResponseInterface;
use Symfony\Contracts\HttpClient\ResponseStreamInterface;

/**
 * The HTTP client of the generic platform: every request carries the effective OpenAI key
 * (stored customer key, or AI_API_KEY in platform mode), so a key saved in settings overrides
 * the environment one for the whole request without rebuilding the platform.
 *
 * Credentials are only attached to OpenAI-compatible destinations the resolver has approved;
 * unrelated providers (Hugging Face, Ollama, local models) keep their existing headers.
 */
final class OpenAiKeyAuthClient implements HttpClientInterface
{
    public function __construct(
        private HttpClientInterface $inner,
        private OpenAiKeyResolver $resolver,
    ) {}

    public function request(string $method, string $url, array $options = []): ResponseInterface
    {
        return $this->inner->request($method, $url, $this->withKey($options));
    }

    public function stream(ResponseInterface|iterable $responses, ?float $timeout = null): ResponseStreamInterface
    {
        // Streaming already-created responses: the auth was bound when the request was made.
        return $this->inner->stream($responses, $timeout);
    }

    public function withOptions(array $options): static
    {
        return new self($this->inner->withOptions($options), $this->resolver);
    }

    private function withKey(array $options): array
    {
        $key = $this->resolver->effective();
        if (null === $key) {
            return $options;
        }

        $options['auth_bearer'] = $key;

        return $options;
    }
}
