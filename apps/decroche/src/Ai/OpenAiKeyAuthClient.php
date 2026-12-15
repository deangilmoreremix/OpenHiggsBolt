<?php

declare(strict_types=1);

namespace App\Ai;

use Symfony\Contracts\HttpClient\HttpClientInterface;
use Symfony\Contracts\HttpClient\ResponseInterface;
use Symfony\Contracts\HttpClient\StreamableInterface;

/**
 * The HTTP client of the generic platform: every request carries the effective OpenAI key (stored, or AI_API_KEY),
 * so a key saved in settings overrides the environment one for the whole request without rebuilding the platform.
 */
final class OpenAiKeyAuthClient implements HttpClientInterface
{
    public function __construct(
        private HttpClientInterface $inner,
        private OpenAiKeyResolver $resolver,
    ) {
    }

    public function request(string $method, string $url, array $options = []): ResponseInterface
    {
        return $this->inner->request($method, $url, $this->withKey($options));
    }

    public function stream(string $method, string $url, array $options = []): StreamableInterface
    {
        return $this->inner->stream($method, $url, $this->withKey($options));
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