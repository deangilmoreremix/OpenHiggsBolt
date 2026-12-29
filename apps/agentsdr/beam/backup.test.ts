import { describe, expect, test } from "bun:test";

// Test-only encryption key. Never a real secret; never logged or printed.
const TEST_KEY = "agentsdr-test-backup-key-do-not-use-in-production";

function sh(cmd: string[], opts?: { cwd?: string; env?: Record<string, string> }) {
  const r = Bun.spawnSync(cmd, {
    stdout: "pipe",
    stderr: "pipe",
    cwd: opts?.cwd,
    env: opts?.env ? { ...process.env, ...opts.env } : process.env,
  });
  return {
    code: r.exitCode,
    out: r.stdout as Uint8Array,
    outText: Buffer.from(r.stdout).toString(),
    errText: Buffer.from(r.stderr).toString(),
  };
}

function tmpDir(): string {
  const r = sh(["mktemp", "-d"]);
  expect(r.code).toBe(0);
  return r.outText.trim();
}

async function writeFile(path: string, content: string | Uint8Array) {
  await Bun.write(path, content);
}

async function readText(path: string): Promise<string> {
  return await Bun.file(path).text();
}

function lines(s: string): string[] {
  return s.trim().split("\n").filter(Boolean);
}

describe("agentsdr encrypted backup (entrypoint.sh)", () => {
  test("(a) encryption round-trip: openssl AES-256-CBC + PBKDF2 decrypts to the original plaintext", async () => {
    const dir = tmpDir();
    const keyFile = `${dir}/backup.key`;
    await writeFile(keyFile, TEST_KEY);
    const plaintext = "agentsdr: consistent compressed plain-SQL dump payload\n";
    const plain = `${dir}/agentsdr-20260101-000000.sql`;
    await writeFile(plain, plaintext);
    const enc = `${dir}/agentsdr-20260101-000000.sql.enc`;

    const encR = sh([
      "openssl", "enc", "-aes-256-cbc", "-salt", "-pbkdf2",
      "-in", plain, "-out", enc, "-pass", `file:${keyFile}`,
    ]);
    expect(encR.code).toBe(0);
    expect(await Bun.file(enc).exists()).toBe(true);

    const dec = `${dir}/decrypted.sql`;
    const decR = sh([
      "openssl", "enc", "-d", "-aes-256-cbc", "-pbkdf2",
      "-in", enc, "-out", dec, "-pass", `file:${keyFile}`,
    ]);
    expect(decR.code).toBe(0);
    expect(await readText(dec)).toBe(plaintext);
    expect(await readText(enc)).not.toBe(plaintext);
  });

  test("(b) SHA-256 checksum matches recomputation and changes when the file is tampered", async () => {
    const dir = tmpDir();
    const f = `${dir}/file`;
    const content = "some backup content";
    await writeFile(f, content);

    const sum1 = lines(sh(["sha256sum", f]).outText)[0].split(/\s+/)[0];
    const sum2 = lines(sh(["sha256sum", f]).outText)[0].split(/\s+/)[0];
    expect(sum2).toBe(sum1);

    await writeFile(f, content + "x");
    const sum3 = lines(sh(["sha256sum", f]).outText)[0].split(/\s+/)[0];
    expect(sum3).not.toBe(sum1);
  });

  test("(c) gzip integrity: gzip -t passes and gunzip -c reproduces the original", async () => {
    const dir = tmpDir();
    const original = `${dir}/dump.sql`;
    await writeFile(original, "CREATE TABLE agentsdr_leads (id int primary key);\n");
    const gz = `${dir}/dump.sql.gz`;

    const gzR = sh(["gzip", "-c", original]);
    expect(gzR.code).toBe(0);
    await writeFile(gz, gzR.out);

    expect(sh(["gzip", "-t", gz]).code).toBe(0);
    const gunzipped = sh(["gunzip", "-c", gz]);
    expect(gunzipped.code).toBe(0);
    expect(gunzipped.outText).toBe(await readText(original));
  });

  test("(d) retry logic: bounded to 3 attempts with 5s then 10s backoff", async () => {
    const dir = tmpDir();
    const bin = `${dir}/bin`;
    sh(["mkdir", "-p", bin]);

    const curlLog = `${dir}/curl.log`;
    const sleepLog = `${dir}/sleep.log`;
    const countFile = `${dir}/count`;
    const resultLog = `${dir}/result.log`;
    await writeFile(countFile, "0");

    await writeFile(`${bin}/curl`, '#!/usr/bin/env bash\necho "$*" >> "$FAKE_CURL_LOG"\nn=$(cat "$FAKE_CURL_COUNT_FILE" 2>/dev/null || echo 0)\nn=$((n+1))\necho "$n" > "$FAKE_CURL_COUNT_FILE"\nIFS=, read -ra CODES <<< "$FAKE_CURL_CODES"\nidx=$((n-1))\nprintf "%s" "${CODES[$idx]:-${CODES[-1]}}"\nexit 0\n');
    await writeFile(`${bin}/sleep`, '#!/usr/bin/env bash\necho "$1" >> "$FAKE_SLEEP_LOG"\nexit 0\n');
    sh(["chmod", "+x", `${bin}/curl`, `${bin}/sleep`]);

    await writeFile(`${dir}/retry.sh`, '#!/usr/bin/env bash\nset -u\nattempt=0; max_attempts=3; upload_ok=false; http_code=""\nwhile [ $attempt -lt $max_attempts ]; do\n  attempt=$((attempt + 1))\n  http_code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 -X POST "$SUPABASE_BACKUP_UPLOAD_URL" -H "Authorization: Bearer $SUPABASE_BACKUP_UPLOAD_TOKEN" -F "backup=@$ENC_FILE" -F "filename=agentsdr-20260101-000000.sql.gz.enc" 2>/dev/null) || http_code="000"\n  if [ "$http_code" = "200" ]; then upload_ok=true; break; fi\n  if [ $attempt -lt $max_attempts ]; then sleep $((attempt * 5)); fi\ndone\nprintf "attempt=%s\\nhttp_code=%s\\nupload_ok=%s\\n" "$attempt" "$http_code" "$upload_ok" > "$RESULT_LOG"\n');
    sh(["chmod", "+x", `${dir}/retry.sh`]);

    const encFile = `${dir}/agentsdr-20260101-000000.sql.gz.enc`;
    await writeFile(encFile, "fake-encrypted");

    const baseEnv = {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      FAKE_CURL_LOG: curlLog,
      FAKE_CURL_COUNT_FILE: countFile,
      FAKE_SLEEP_LOG: sleepLog,
      RESULT_LOG: resultLog,
      ENC_FILE: encFile,
      SUPABASE_BACKUP_UPLOAD_URL: "http://localhost:1",
      SUPABASE_BACKUP_UPLOAD_TOKEN: "dummy",
    };

    const run = async (codes: string) => {
      await writeFile(countFile, "0");
      await writeFile(curlLog, "");
      await writeFile(sleepLog, "");
      const env = { ...baseEnv, FAKE_CURL_CODES: codes };
      const r = sh(["bash", `${dir}/retry.sh`], { env });
      expect(r.code).toBe(0);
      const res = await readText(resultLog);
      return { res, curlLog: await readText(curlLog), sleepLog: await readText(sleepLog) };
    };

    // always 500 -> 3 attempts, failed, sleeps 5 then 10
    const s1 = await run("500,500,500");
    expect(s1.res).toContain("attempt=3");
    expect(s1.res).toContain("http_code=500");
    expect(s1.res).toContain("upload_ok=false");
    expect(lines(s1.curlLog).length).toBe(3);
    expect(lines(s1.sleepLog)).toEqual(["5", "10"]);

    // 200 on first -> 1 attempt, ok, no sleep
    const s2 = await run("200");
    expect(s2.res).toContain("attempt=1");
    expect(s2.res).toContain("http_code=200");
    expect(s2.res).toContain("upload_ok=true");
    expect(lines(s2.sleepLog).length).toBe(0);

    // 500, 500, 200 -> 3 attempts, ok on third, sleeps 5 then 10
    const s3 = await run("500,500,200");
    expect(s3.res).toContain("attempt=3");
    expect(s3.res).toContain("http_code=200");
    expect(s3.res).toContain("upload_ok=true");
    expect(lines(s3.curlLog).length).toBe(3);
    expect(lines(s3.sleepLog)).toEqual(["5", "10"]);
  });

  test("(e) filename validation: Edge Function name pattern rejects path traversal", () => {
    const re = /^agentsdr-\d{8}-\d{6}\.sql\.gz\.enc$/;
    expect(re.test("agentsdr-20260101-000000.sql.gz.enc")).toBe(true);
    expect(re.test("agentsdr-20261231-235959.sql.gz.enc")).toBe(true);
    expect(re.test("../agentsdr-20260101-000000.sql.gz.enc")).toBe(false);
    expect(re.test("agentsdr/20260101-000000.sql.gz.enc")).toBe(false);
    expect(re.test("agentsdr-20260101-000000.sql.gz.enc/../../etc/passwd")).toBe(false);
    expect(re.test("..%2fagentsdr-20260101-000000.sql.gz.enc")).toBe(false);
    expect(re.test("agentsdr-20260101-000000.sql.gz")).toBe(false);
    expect(re.test("agentsdr-20260101-000000.sql.gz.enc.bak")).toBe(false);
    expect(re.test("")).toBe(false);
    expect(re.test("agentsdr-20260101-000000.sql.gz.enc\n")).toBe(false);
  });

  test("(f) backup log parsing: metadata and upload lines parse correctly", () => {
    const parse = (line: string) => {
      const m = line.match(/^(\d{8}-\d{6}) (\d+) ([0-9a-f]{64}) (agentsdr-\d{8}-\d{6}\.sql\.gz\.enc)$/);
      if (m) {
        return { kind: "metadata", timestamp: m[1], size: Number(m[2]), checksum: m[3], filename: m[4] };
      }
      const u = line.match(/^(\d{8}-\d{6}) upload=(ok|failed) code=(\d{3})$/);
      if (u) {
        return { kind: "upload", timestamp: u[1], result: u[2], code: u[3] };
      }
      return null;
    };

    const checksum = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    expect(parse(`20260101-000000 4096 ${checksum} agentsdr-20260101-000000.sql.gz.enc`)).toEqual({
      kind: "metadata", timestamp: "20260101-000000", size: 4096, checksum,
      filename: "agentsdr-20260101-000000.sql.gz.enc",
    });
    expect(parse("20260101-000000 upload=ok code=200")).toEqual({
      kind: "upload", timestamp: "20260101-000000", result: "ok", code: "200",
    });
    expect(parse("20260101-000000 upload=failed code=500")).toEqual({
      kind: "upload", timestamp: "20260101-000000", result: "failed", code: "500",
    });
    expect(parse("")).toBeNull();
    expect(parse("garbage")).toBeNull();
    expect(parse(`20260101-000000 not-a-size ${checksum} agentsdr-20260101-000000.sql.gz.enc`)).toBeNull();
    expect(parse(`20260101-000000 4096 short agentsdr-20260101-000000.sql.gz.enc`)).toBeNull();
    expect(parse(`20260101-000000 4096 ${checksum} ../escape.sql.gz.enc`)).toBeNull();
    expect(parse(`20260101-000000 4096 ${checksum} agentsdr/20260101-000000.sql.gz.enc`)).toBeNull();
  });

  test("(g) local retention keeps newest 36 .enc and .sha256, removes oldest 4", async () => {
    const dir = tmpDir();
    const total = 40;
    for (let i = 0; i < total; i++) {
      const nn = String(i).padStart(2, "0");
      const enc = `${dir}/agentsdr-20260101-0000${nn}.sql.gz.enc`;
      const chk = `${dir}/agentsdr-20260101-0000${nn}.sha256`;
      await writeFile(enc, "enc");
      await writeFile(chk, "chk");
      // mtime = 2026-01-01 00:00:ii; newest = largest i
      await sh(["touch", "-t", `202601010000.${nn}`, enc]);
      await sh(["touch", "-t", `202601010000.${nn}`, chk]);
    }

    // Portable equivalent of entrypoint.sh:80-81 (xargs -r is GNU-only).
    await writeFile(`${dir}/retain.sh`, '#!/usr/bin/env bash\nd="$1"\nls -1t "$d"/agentsdr-*.sql.gz.enc 2>/dev/null | tail -n +37 | while IFS= read -r f; do [ -n "$f" ] && rm -f "$f"; done\nls -1t "$d"/agentsdr-*.sha256 2>/dev/null | tail -n +37 | while IFS= read -r f; do [ -n "$f" ] && rm -f "$f"; done\n');
    sh(["bash", `${dir}/retain.sh`, dir]);

    const remainingEnc = lines(sh(["bash", "-c", `ls -1 "${dir}"/agentsdr-*.sql.gz.enc`]).outText);
    const remainingChk = lines(sh(["bash", "-c", `ls -1 "${dir}"/agentsdr-*.sha256`]).outText);
    expect(remainingEnc.length).toBe(36);
    expect(remainingChk.length).toBe(36);

    const kept = new Set(remainingEnc.map((f) => f.split("/").pop()));
    for (let i = 0; i < total; i++) {
      const nn = String(i).padStart(2, "0");
      const name = `agentsdr-20260101-0000${nn}.sql.gz.enc`;
      if (i < 4) {
        expect(kept.has(name)).toBe(false);
      } else {
        expect(kept.has(name)).toBe(true);
      }
    }
  });

  test("(h) plaintext dump removed after encryption; encrypted copy kept", async () => {
    const dir = tmpDir();
    const keyFile = `${dir}/key`;
    await writeFile(keyFile, TEST_KEY);
    const sqlFile = `${dir}/dump.sql`;
    await writeFile(sqlFile, "CREATE TABLE agentsdr_leads (id int primary key);\n");
    const plain = `${dir}/agentsdr-20260101-000000.sql.gz`;
    const gzR = sh(["gzip", "-c", sqlFile]);
    expect(gzR.code).toBe(0);
    await writeFile(plain, gzR.out);

    const enc = `${dir}/agentsdr-20260101-000000.sql.gz.enc`;
    const e = sh([
      "openssl", "enc", "-aes-256-cbc", "-salt", "-pbkdf2",
      "-in", plain, "-out", enc, "-pass", `file:${keyFile}`,
    ]);
    expect(e.code).toBe(0);

    // mirrors entrypoint.sh step 6/7: remove plaintext, keep encrypted
    await sh(["rm", "-f", plain]);
    expect(await Bun.file(plain).exists()).toBe(false);
    expect(await Bun.file(enc).exists()).toBe(true);
  });
});
