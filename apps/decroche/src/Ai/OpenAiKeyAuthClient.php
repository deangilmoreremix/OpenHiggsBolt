<?php

declare(strict_types=1);

namespace App\Ai;

use Symfony\Component\DependencyInjection\Attribute\AsDecorator;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\DependencyInjection\Attribute\AutowireDecorated;
use Symfony\Contracts\HttpClient\HttpClientInterface;
use Symfony\Contracts\HttpClient\ResponseInterface;
use Symfony\Contracts\HttpClient\ResponseStreamInterface;

/**
 * The HTTP client of the model platform (`ai.http_client`), and the ONE place a model credential enters a request.
 *
 * config/packages/ai.yaml gives the platform AI_API_KEY, which Symfony AI sets as `auth_bearer` on every request. This
 * decorator replaces it with the credential OpenAiKeyResolver says the request may use (the signed-in tenant's, the
 * instance's, or AI_API_KEY in platform mode) and keeps it from reaching anyone else:
 *
 *  - The credential is attached only when the final URL (resolved against base_uri) is https and its host is AI_BASE_URL's host
 *    or listed in AI_ALLOWED_CREDENTIAL_HOSTS. Any other destination never gets it, and the platform key the platform put
 *    there is removed from a request that would not be allowed to carry it (an http:// URL, say).
 *  - A request that carries it is sent with max_redirects = 0, so a redirect cannot forward it elsewhere.
 *  - When there is no credential to send (mode disabled, byok without a usable customer key) the request is refused with
 *    a ModelException before anything touches the network: failing closed, never falling back to the platform key.
 *
 * Headers a caller gave for some unrelated provider are left alone.
 */
#[AsDecorator('ai.http_client')]
final class OpenAiKeyAuthClient implements HttpClientInterface
{
    /** @var list<string> */
    private array $approvedHosts;

    public function __construct(
        #[AutowireDecorated]
        private readonly HttpClientInterface $inner,
        private readonly OpenAiKeyResolver $resolver,
        #[Autowire(env: 'AI_BASE_URL')]
        string $baseUrl = '',
        #[Autowire(env: 'AI_ALLOWED_CREDENTIAL_HOSTS')]
        string $allowedHosts = '',
        private readonly ?string $baseUri = null,
        ?array $approvedHosts = null,
    ) {
        $this->approvedHosts = $approvedHosts ?? self::hosts($baseUrl, $allowedHosts);
    }

    /** @return list<string> */
    public function approvedHosts(): array
    {
        return $this->approvedHosts;
    }

    public function request(string $method, string $url, array $options = []): ResponseInterface
    {
        $target = CredentialUrl::resolveTarget($url, $options['base_uri'] ?? $this->baseUri);

        if (null !== $target && 'https' === $target['scheme'] && \in_array($target['host'], $this->approvedHosts, true)) {
            $options = $this->withCredential($options);
        } else {
            $options = $this->withoutPlatformKey($options);
        }

        return $this->inner->request($method, $url, $options);
    }

    public function stream(ResponseInterface|iterable $responses, ?float $timeout = null): ResponseStreamInterface
    {
        // The responses already exist: their credential was decided when each request was made.
        return $this->inner->stream($responses, $timeout);
    }

    public function withOptions(array $options): static
    {
        $baseUri = $options['base_uri'] ?? $this->baseUri;

        return new self($this->inner->withOptions($options), $this->resolver, '', '', \is_string($baseUri) ? $baseUri : (null === $baseUri ? null : (string) $baseUri), $this->approvedHosts);
    }

    /** @param array<string, mixed> $options */
    private function withCredential(array $options): array
    {
        $key = $this->resolver->effective();
        if (null === $key) {
            throw new ModelException('disabled' === $this->resolver->mode()
                ? 'AI is disabled on this instance.'
                : 'AI is not available: no OpenAI key is configured for this account. Add one in Settings.');
        }

        unset($options['auth_basic'], $options['user']);
        if (isset($options['headers']) && \is_array($options['headers'])) {
            foreach ($options['headers'] as $name => $value) {
                $line = \is_string($name) ? $name : (\is_string($value) ? $value : '');
                if (str_starts_with(strtolower(ltrim($line)), 'authorization')) {
                    unset($options['headers'][$name]);
                }
            }
        }
        $options['auth_bearer'] = $key;
        $options['max_redirects'] = 0;

        return $options;
    }

    /** @param array<string, mixed> $options */
    private function withoutPlatformKey(array $options): array
    {
        if (isset($options['auth_bearer']) && \is_string($options['auth_bearer']) && $this->resolver->isPlatformKey($options['auth_bearer'])) {
            unset($options['auth_bearer']);
        }

        return $options;
    }

    /** @return list<string> */
    private static function hosts(string $baseUrl, string $allowed): array
    {
        $hosts = [];
        $base = parse_url(trim($baseUrl), PHP_URL_HOST);
        if (\is_string($base) && '' !== $base) {
            $hosts[] = strtolower(rtrim($base, '.'));
        }
        foreach (explode(',', $allowed) as $host) {
            $host = strtolower(rtrim(trim($host), '.'));
            if ('' !== $host && 1 === preg_match('/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/', $host)) {
                $hosts[] = $host;
            }
        }

        return array_values(array_unique($hosts));
    }
}
