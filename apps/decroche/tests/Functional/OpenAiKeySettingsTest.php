<?php

declare(strict_types=1);

namespace App\Tests\Functional;

use App\Ai\OpenAiKeyResolver;
use App\Repository\DoctrineOpenAiKeyRepository;

/**
 * The settings page: a manager saves an OpenAI key (stored encrypted, never the plain key), shows it once, and
 * clears it; a too-short key is refused.
 */
final class OpenAiKeySettingsTest extends FunctionalTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->signIn($this->manager());
    }

    public function testAManagerCanSaveShowAndClearTheKey(): void
    {
        $crawler = $this->client->request('GET', '/settings/ai-key');
        self::assertResponseIsSuccessful();
        self::assertSelectorTextContains('main', 'No OpenAI key is saved');

        $this->client->submit($crawler->selectButton('Save')->form(), ['key' => "  \"sk-test-1234567890\"  "]);
        self::assertResponseRedirects('/settings/ai-key');
        $this->client->followRedirect();
        self::assertSelectorTextContains('main', 'Saved. Model calls use this key.');
        // The page shows a mask, not the key.
        self::assertStringNotContainsString('sk-test-1234567890', $this->client->getResponse()->getContent());

        $encrypted = $this->service(DoctrineOpenAiKeyRepository::class)->findEncrypted();
        self::assertNotNull($encrypted);
        self::assertStringNotContainsString('sk-test-1234567890', $encrypted);
        self::assertSame('sk-test-1234567890', $this->service(OpenAiKeyResolver::class)->stored());

        // Show posts the key back once, with no cache.
        $crawler = $this->client->request('GET', '/settings/ai-key');
        $this->client->submit($crawler->selectButton('Show')->form());
        self::assertResponseIsSuccessful();
        self::assertStringContainsString('no-store', (string) $this->client->getResponse()->headers->get('Cache-Control'));
        self::assertStringContainsString('sk-test-1234567890', $this->client->getResponse()->getContent());

        // Clear deletes the row; the env key takes over again.
        $crawler = $this->client->request('GET', '/settings/ai-key');
        $this->client->submit($crawler->selectButton('Clear saved key')->form());
        self::assertResponseRedirects('/settings/ai-key');
        $this->client->followRedirect();
        self::assertSelectorTextContains('main', 'No OpenAI key is saved');
        self::assertNull($this->service(DoctrineOpenAiKeyRepository::class)->findEncrypted());
    }

    public function testATooShortKeyIsRefused(): void
    {
        $crawler = $this->client->request('GET', '/settings/ai-key');
        $this->client->submit($crawler->selectButton('Save')->form(), ['key' => ' short ']);
        $this->client->followRedirect();

        self::assertSelectorTextContains('main', 'at least 8 characters');
        self::assertNull($this->service(DoctrineOpenAiKeyRepository::class)->findEncrypted());
    }

    public function testASellerCannotOpenThePage(): void
    {
        $this->signIn($this->member());
        $this->client->request('GET', '/settings/ai-key');
        self::assertResponseStatusCodeSame(403);
    }
}