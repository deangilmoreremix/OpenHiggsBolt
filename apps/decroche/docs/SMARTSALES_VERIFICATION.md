# SmartSales host: verification evidence

Everything below is the real output of the commands shown, captured on 2026-12-16 in the build container (PHP 8.5.13, SQLite 3.45.1,
Node 22, PHPUnit 13.4.5). Nothing here was run on Docker/Beam: **there is no docker daemon in this environment**, so the
`Dockerfile.beam` image build, the container healthcheck and `docker/beam-entrypoint.sh` at runtime were not exercised (the
entrypoint was only syntax-checked with `sh -n`). Nothing was run against a real OpenAI/Hugging Face endpoint: every model client in
the tests is a `MockHttpClient` or the scripted test platform.

How the patched tree is tested without patching git: `host/apply.mjs --apply --target /tmp/dec-build` on a copy of the app (vendor
packages symlinked, `vendor/composer` and the autoload files copied so PSR-4 resolves to the copy). The checked-in tree stays upstream.

## 1. Overlay applies, idempotently, only to the copy

```
$ node host/apply.mjs            # dry run on the checked-in tree (changes nothing)
0/34 patches applied, 34 pending, 27 overlay file(s) to copy, 0 error(s) — target /home/user/OpenHiggsBolt/apps/decroche
$ node host/apply.mjs --apply --target /tmp/dec-build && node host/apply.mjs --check --target /tmp/dec-build
34/34 patches applied, 0 pending, 0 overlay file(s) to copy, 0 error(s) — target /tmp/dec-build
$ node host/apply.mjs --apply --target /tmp/dec-build   # again
34/34 patches applied, 0 pending, 0 overlay file(s) to copy, 0 error(s) — target /tmp/dec-build
$ git status --short -- src config   # the checked-in tree is not patched
0
```

## 2. Static checks

```
$ cd apps/decroche; for f in $(git ls-files "*.php"); do php -l $f; done   # includes host/overlay/**
files checked: 304, with syntax errors: 0

##### /home/user/OpenHiggsBolt/apps/decroche
$ php bin/console lint:yaml config

 [OK] All 30 YAML files contain valid syntax.                                   

$ php bin/console lint:twig templates

 [OK] All 59 Twig files contain valid syntax.                                   

$ php bin/console lint:container

 [OK] The container was linted successfully: all services are injected with     
      values that are compatible with their type declarations.                  

##### /tmp/dec-build
$ php bin/console lint:yaml config

 [OK] All 30 YAML files contain valid syntax.                                   

$ php bin/console lint:twig templates

 [OK] All 59 Twig files contain valid syntax.                                   

$ php bin/console lint:container

 [OK] The container was linted successfully: all services are injected with     
      values that are compatible with their type declarations.                  

```

(`lint:*` run with `APP_ENV=dev`, `AI_API_KEY` empty as in `.env`. The checked-in tree and the patched copy both pass.)

## 3. Test suites

```
$ cd apps/decroche && APP_ENV=test vendor/bin/phpunit   # unpatched (checked-in) tree

Time: 00:25.275, Memory: 99.00 MB

OK (538 tests, 2150 assertions)
$ cd /tmp/dec-build && APP_ENV=test phpunit   # patched build copy (node host/apply.mjs --apply --target /tmp/dec-build)

Time: 00:29.449, Memory: 121.00 MB

OK (586 tests, 2449 assertions)
$ node --test host/apply.test.mjs
# tests 13
# pass 13
# fail 0
# cancelled 0
# skipped 0
```

Counts: PHPUnit unpatched **538 tests / 2150 assertions, 0 failures, 0 skipped**; PHPUnit patched **586 tests / 2449 assertions, 0
failures, 0 skipped** (the 48 extra are `host/overlay/tests/Host/*`); `node --test host/apply.test.mjs` **13 pass, 0 fail, 0 skipped**.

Prerequisite: the functional tests render pages that need the importmap vendor asset (`assets/vendor/@hotwired/stimulus`, git-ignored).
It is fetched with `php bin/console importmap:install` (jsdelivr; the Docker build does the same). Without it the upstream functional
tests error or fail (63 errors, 11 failures) on "The @hotwired/stimulus vendor asset is missing", independent of this work.

Defects found only because the reference overlay was actually executed (it had never been run with PHP): the moved `LocaleListener`
left the translator on the default language (fixed by `HostLocaleListener`), the upstream `AccessTest` pins `X-Frame-Options: DENY`
while the hosted app is framed on purpose (anchored test patch `access-test-framing`), `MigrationTenantTest::run()` clashed with
PHPUnit's final `TestCase::run()`.

## 4. Database verification

Script: `host/verify-db.php` (run on the patched copy, throwaway SQLite files under `/tmp/dec-verify`, never `var/`). The pre-SmartSales
database is a real one: migrations only up to `Version20261114060614`, then rows seeded by SQL (1 company, 3 members, 1 invitation, 1
mission, 2 scenarios, 2 calls one with a debrief). There is no `sqlite3` binary here, so the backup uses `VACUUM INTO` (the SQL
equivalent of `.backup`) after `PRAGMA wal_checkpoint(TRUNCATE)`.

```
$ cd /tmp/dec-build && php host/verify-db.php /tmp/dec-verify /home/user/OpenHiggsBolt/apps/decroche
Environment
  php 8.5.13, sqlite 3.45.1, work dir /tmp/dec-verify

=== (i) fresh install: migrate from an empty database ===
$ DATABASE_URL=sqlite:////tmp/dec-verify/fresh.db php bin/console doctrine:migrations:migrate --no-interaction
    [notice] Migrating up to DoctrineMigrations\Version20261215000001
    [notice] finished in 16ms, used 58.5M memory, 8 migrations executed, 40 sql queries
    
     [OK] Successfully migrated to version: DoctrineMigrations\Version20261215000001
    (exit 0)
  PASS  migrate from empty exits 0
  tables: company, doctrine_migration_versions, invitation, member, mission, openai_key_settings, practice_call, scenario, tenant, tenant_api_key
  PASS  table company exists
  PASS  table member exists
  PASS  table invitation exists
  PASS  table mission exists
  PASS  table scenario exists
  PASS  table practice_call exists
  PASS  table tenant exists
  PASS  table tenant_api_key exists
  PASS  table openai_key_settings exists
  PASS  openai_key_settings.customer_id exists
  PASS  a fresh install has no legacy tenant and no company
$ DATABASE_URL=sqlite:////tmp/dec-verify/fresh.db php bin/console doctrine:schema:validate
    Mapping
    -------
    
     [OK] The mapping files are correct.
    
    Database
    --------
    
     [ERROR] The database schema is not in sync with the current mapping file.
    (exit 2)
  PASS  doctrine:schema:validate: in sync, or drifting only on the known tenant foreign keys/index names (invitation, member, company, tenant_api_key)
  -- the checked-in (unpatched) tree, for comparison --
  PASS  unpatched tree: migrate from empty exits 0
$ DATABASE_URL=sqlite:////tmp/dec-verify/pristine.db php bin/console doctrine:schema:validate
    Mapping
    -------
    
     [OK] The mapping files are correct.
    
    Database
    --------
    
     [OK] The database schema is in sync with the mapping files.
    (exit 0)
  PASS  unpatched tree: doctrine:schema:validate in sync

=== (ii) upgrade: a database at the last upstream migration, with data, migrated to latest ===
$ DATABASE_URL=sqlite:////tmp/dec-verify/legacy.db php bin/console doctrine:migrations:migrate 'DoctrineMigrations\Version20261114060614' --no-interaction
    [notice] Migrating up to DoctrineMigrations\Version20261114060614
    [notice] finished in 5.3ms, used 16M memory, 4 migrations executed, 23 sql queries
    
     [OK] Successfully migrated to version: DoctrineMigrations\Version20261114060614
    (exit 0)
  PASS  migrated to DoctrineMigrations\Version20261114060614
  PASS  the legacy database has no tenant table yet
  seeded rows: {"company":1,"member":3,"invitation":1,"mission":1,"scenario":2,"practice_call":2}
  PASS  migrated to DoctrineMigrations\Version20261215000000 (instance-wide key table, no customer_id)
  stored: one AES-GCM instance key, one libsodium (first release) tenant key; both under key A
$ DATABASE_URL=sqlite:////tmp/dec-verify/legacy.db php bin/console doctrine:migrations:migrate --no-interaction
    [notice] Migrating up to DoctrineMigrations\Version20261215000001
    [notice] finished in 2.2ms, used 16M memory, 1 migrations executed, 2 sql queries
    
     [OK] Successfully migrated to version: DoctrineMigrations\Version20261215000001
    (exit 0)
  PASS  migrate to latest exits 0
  PASS  legacy rows of company survive unchanged (1 rows, identical content)
  PASS  legacy rows of member survive unchanged (3 rows, identical content)
  PASS  legacy rows of invitation survive unchanged (1 rows, identical content)
  PASS  legacy rows of mission survive unchanged (1 rows, identical content)
  PASS  legacy rows of scenario survive unchanged (2 rows, identical content)
  PASS  legacy rows of practice_call survive unchanged (2 rows, identical content)
  PASS  a "legacy" tenant was created for the existing workspace
  PASS  every company row has tenant_id = legacy tenant (1)
  PASS  every member row has tenant_id = legacy tenant (1)
  PASS  every invitation row has tenant_id = legacy tenant (1)
  PASS  legacy tenant carries the first member's email
  PASS  openai_key_settings.customer_id and tenant_api_key exist
  PASS  the instance credential survives the upgrade (customer_id NULL) and still decrypts under key A
  PASS  the first-release tenant ciphertext is untouched by the upgrade
  PASS  doctrine:schema:validate after the upgrade: in sync, or only the known tenant foreign-key drift (invitation, member, company, tenant_api_key)

=== (iii) migrate twice is a no-op; status ===
$ DATABASE_URL=sqlite:////tmp/dec-verify/legacy.db php bin/console doctrine:migrations:migrate --no-interaction
    [OK] Already at the latest version ("DoctrineMigrations\Version20261215000001")
    (exit 0)
  PASS  second migrate: already at the latest version
  PASS  the database file is byte-identical after the no-op migrate
$ DATABASE_URL=sqlite:////tmp/dec-verify/legacy.db php bin/console doctrine:migrations:status
    +-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
    | Configuration                                                                                                                                                                                                                                       |
    +----------------------+----------------------+-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
    | Storage              | Type                 | Doctrine\Migrations\Metadata\Storage\TableMetadataStorageConfiguration                                                                                                                                |
    |                      | Table Name           | doctrine_migration_versions                                                                                                                                                                           |
    |                      | Column Name          | version                                                                                                                                                                                               |
    |-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
    | Database             | Driver               | Doctrine\DBAL\Driver\Middleware\AbstractDriverMiddleware@anonymous\/home/user/OpenHiggsBolt/apps/decroche/vendor/doctrine/dbal/src/Driver/AbstractSQLiteDriver/Middleware/EnableForeignKeys.php:17$85 |
    |                      | Name                 | main                                                                                                                                                                                                  |
    |-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
    | Versions             | Previous             | DoctrineMigrations\Version20261215000000                                                                                                                                                              |
    |                      | Current              | DoctrineMigrations\Version20261215000001                                                                                                                                                              |
    |                      | Next                 | Already at latest version                                                                                                                                                                             |
    |                      | Latest               | DoctrineMigrations\Version20261215000001                                                                                                                                                              |
    |-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
    | Migrations           | Executed             | 8                                                                                                                                                                                                     |
    |                      | Executed Unavailable | 0                                                                                                                                                                                                     |
    |                      | Available            | 8                                                                                                                                                                                                     |
    |                      | New                  | 0                                                                                                                                                                                                     |
    |-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
    | Migration Namespaces | DoctrineMigrations   | /tmp/dec-build/migrations                                                                                                                                                                             |
    +----------------------+----------------------+-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
    (exit 0)

=== (vi) existing credentials after rotation (key A -> key B) ===
$ DATABASE_URL=sqlite:////tmp/dec-verify/legacy.db php bin/console app:openai-key:rotate --dry-run   (OPENAI_ENCRYPTION_KEY set)
    Dry run: 2 re-encrypted, 0 already current, 0 unreadable.
    (exit 0)
  PASS  dry run reports 2 rows to re-encrypt
  PASS  the dry run wrote nothing
$ DATABASE_URL=sqlite:////tmp/dec-verify/legacy.db php bin/console app:openai-key:rotate   (OPENAI_ENCRYPTION_KEY set)
    Done: 2 re-encrypted, 0 already current, 0 unreadable.
    (exit 0)
  PASS  rotate re-encrypts both rows
  PASS  the instance credential decrypts under key B alone
  PASS  the first-release tenant credential is now AES-GCM and decrypts under key B alone
  PASS  key A no longer reads the rotated row
$ DATABASE_URL=sqlite:////tmp/dec-verify/legacy.db php bin/console app:openai-key:rotate   (OPENAI_ENCRYPTION_KEY set)
    Done: 0 re-encrypted, 2 already current, 0 unreadable.
    (exit 0)
  PASS  rotating again is a no-op
$ DATABASE_URL=sqlite:////tmp/dec-verify/legacy.db php bin/console app:openai-key:rotate   (OPENAI_ENCRYPTION_KEY set)
    Done: 0 re-encrypted, 0 already current, 2 unreadable.
    (exit 1)
  PASS  with neither key known, rotate reports the rows unreadable and fails (and rewrites nothing)
  PASS  the unreadable row is left exactly as it was

=== (iv) migrate down to the last upstream version, then up again (on a copy) ===
$ DATABASE_URL=sqlite:////tmp/dec-verify/downup.db php bin/console doctrine:migrations:migrate 'DoctrineMigrations\Version20261114060614' --no-interaction
    [notice] Migrating down to DoctrineMigrations\Version20261114060614
    [notice] finished in 7ms, used 16M memory, 4 migrations executed, 12 sql queries
    
     [OK] Successfully migrated to version: DoctrineMigrations\Version20261114060614
    (exit 0)
  PASS  migrate down to DoctrineMigrations\Version20261114060614 exits 0
  PASS  tenant, tenant_api_key and openai_key_settings are gone
  PASS  tenant_id columns are gone
  PASS  after down, the legacy rows of company are intact
  PASS  after down, the legacy rows of member are intact
  PASS  after down, the legacy rows of invitation are intact
  PASS  after down, the legacy rows of mission are intact
  PASS  after down, the legacy rows of scenario are intact
  PASS  after down, the legacy rows of practice_call are intact
$ DATABASE_URL=sqlite:////tmp/dec-verify/downup.db php bin/console doctrine:migrations:migrate --no-interaction
    [notice] Migrating up to DoctrineMigrations\Version20261215000001
    [notice] finished in 6.9ms, used 16M memory, 4 migrations executed, 17 sql queries
    
     [OK] Successfully migrated to version: DoctrineMigrations\Version20261215000001
    (exit 0)
  PASS  migrate up again exits 0
  PASS  up again re-creates the legacy tenant and backfills it
  PASS  after up, the legacy rows of company are intact
  PASS  after up, the legacy rows of member are intact
  PASS  after up, the legacy rows of invitation are intact
  PASS  after up, the legacy rows of mission are intact
  PASS  after up, the legacy rows of scenario are intact
  PASS  after up, the legacy rows of practice_call are intact
  note: the credentials live in tables the down migration drops; that loss on a downgrade is by design (re-save the key).

=== (v) backup and recovery ===
  $ sqlite: PRAGMA wal_checkpoint(TRUNCATE); VACUUM INTO '/tmp/dec-verify/backup.db'   (the .backup equivalent; no sqlite3 binary here)
  PASS  backup file written
  PASS  PRAGMA integrity_check on the backup: ok
  PASS  doctrine:migrations:status on the restored database: already at latest version, 0 new migrations
  PASS  migrate on the restored database is a no-op
  PASS  restored: legacy rows of company intact
  PASS  restored: legacy rows of member intact
  PASS  restored: legacy rows of invitation intact
  PASS  restored: legacy rows of mission intact
  PASS  restored: legacy rows of scenario intact
  PASS  restored: legacy rows of practice_call intact
  PASS  restored: the instance credential decrypts under key B
  PASS  restored: the tenant credential decrypts under key B
  PASS  restored: integrity_check ok, foreign_key_check clean
  PASS  restored: doctrine:schema:validate: in sync, or only the known tenant foreign-key drift (invitation, member, company, tenant_api_key)

ALL CHECKS PASSED
```

Reading the results:

- **Known limitation, not hidden:** on a database built by migrations, `doctrine:schema:validate` reports the host tables
  (`company`, `member`, `invitation`, `tenant_api_key`) as out of sync with the mapping, because SQLite cannot `ADD COLUMN ... REFERENCES`,
  so the host migrations add `tenant_id` without the `ON DELETE CASCADE` foreign key the mapping declares (and use shorter index names).
  The unpatched tree is fully in sync. The app never deletes a tenant, and tenant scoping is enforced in queries, not by the FK;
  a later migration could rebuild the four tables with `PRAGMA foreign_keys=OFF`, which was judged riskier than the drift (rebuilding
  `member` with foreign keys on cascades into missions, calls and scenarios). `host/verify-db.php` asserts the drift is confined to
  those four tables.
- **Downgrade drops credentials by design:** `down()` of the BYOK/host migrations drops `openai_key_settings`, `tenant_api_key` and
  the tenant columns; legacy business rows are preserved (checked), stored customer keys are not.
- **Not covered here:** PostgreSQL (upstream migrations are SQLite DDL), concurrent writers during backup, Beam disk snapshots.

## 5. What the tests prove about BYOK (file map)

| Requirement | Test |
|---|---|
| Destination allow-list (approved https host gets the key; other host, sibling host, userinfo trick, `http://`, scheme-relative do not), `max_redirects = 0`, redirect not followed | `tests/Unit/Ai/OpenAiKeyAuthClientTest.php` |
| `withOptions()` clone keeps class, resolver, allow-list and honours a later `base_uri`; `stream()` pass-through | same |
| byok: missing / unreadable / corrupt / deleted customer key -> `ModelException`, nothing reaches the network, platform key never used | same |
| `disabled` fails closed through the real generic platform (`Factory::createPlatform`) | same (`testTheRealPlatformFails...`) |
| Modes `byok` / `platform` / `disabled` / unknown = disabled | `tests/Unit/Ai/OpenAiKeyResolverTest.php` |
| Two tenants resolve different keys; keyless tenant gets none (not the other's, instance's or platform's) | `OpenAiKeyResolverTest`, `host/overlay/tests/Host/TenantByokTest.php` (real DB, real store) |
| AES-256-GCM layout (12-byte nonce, 16-byte tag), fresh nonces, tamper (nonce/ciphertext/tag), truncated, wrong key, empty/invalid keys, rotation | `tests/Unit/Ai/OpenAiKeyCryptoTest.php` |
| `app:openai-key:rotate` (re-encrypt, dry run, idempotent, unreadable rows untouched) | `tests/Unit/Command/RotateOpenAiKeyCommandTest.php`, `TenantByokTest`, section 4 above (real CLI) |
| First-release libsodium tenant rows still read and are converted | `TenantByokTest`, section 4 |
| Plaintext never exposed: write-only page, no show action, no reveal URL, mask = last four, `Cache-Control: no-store, private`, CSRF | `tests/Functional/OpenAiKeySettingsTest.php`, `HostHardeningTest` |
| Boots and serves with empty `AI_API_KEY` in every mode, and with no encryption key; single decorator | `tests/Functional/ProviderBootTest.php` |
| SSO token: HMAC, audience, issuer, exp with 30 s skew (boundary), iat skew, single-use `jti` incl. grace window, tamper, wrong secret, malformed, audience swap, reusable key token | `host/overlay/tests/Host/SsoTokenTest.php` |
| Hosted: registration form unreachable, no session -> 401 JSON / redirect, replayed or forged links 403, logout ends session | `host/overlay/tests/Host/HostHardeningTest.php` |
| Two unrelated customers isolated (company, team, library, missions, invitations, calls, scenarios) | `host/overlay/tests/Host/TenantIsolationTest.php` |
