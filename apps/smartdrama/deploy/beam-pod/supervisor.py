"""PID 1 of the SmartDrama container: first-boot database set-up, the five processes, keep-warm, shutdown."""
import gzip
import hashlib
import os
import re
import secrets
import shutil
import signal
import subprocess
import sys
import tarfile
import threading
import time
import urllib.request
from pathlib import Path

DATA = Path(os.environ.get("AID_DATA_ROOT", "/data"))
BACKUPS = Path(os.environ.get("AID_BACKUP_DIR", "/backups"))
RUN = Path("/run/aid")
APP = Path("/opt/aid")
MYSQL = Path("/opt/mysql57")
SOCKET = str(RUN / "mysql" / "mysql.sock")  # mysqld's own directory
DB = "aid"

children = {}  # name -> Popen, in start order
stopping = threading.Event()


def log(message):
    print(f"==> {message}", flush=True)


def die(message):
    log(f"ERROR: {message}")
    stop_all()
    sys.exit(1)


def required_secrets():
    """Beam secrets. Nothing has a default, so a missing one stops the start."""
    need = {"SMARTDRAMA_TOKEN_SECRET": 32, "SMARTDRAMA_KEY_ENCRYPTION_SECRET": 32, "SMARTDRAMA_ADMIN_PASSWORD": 16}
    bad = [f"{name} (at least {n} characters)" for name, n in need.items() if len(os.environ.get(name, "")) < n]
    password = os.environ.get("SMARTDRAMA_ADMIN_PASSWORD", "")
    # The app's sign-in refuses passwords longer than 20 (UserConstants.PASSWORD_MAX_LENGTH).
    if "admin123" in password.lower() or len(password) > 20:
        bad.append("SMARTDRAMA_ADMIN_PASSWORD (16 to 20 characters, not containing admin123)")
    if bad:
        die("set these secrets: " + ", ".join(bad))


def internal_passwords():
    """MySQL and Redis listen on loopback only; their passwords are made once and kept beside the data."""
    path = DATA / "config" / "internal.env"
    if not path.exists():
        temp = path.with_suffix(".tmp")
        temp.write_text("".join(f"{k}={secrets.token_hex(24)}\n" for k in ("MYSQL_ROOT", "DB", "REDIS")))
        temp.chmod(0o600)
        temp.rename(path)
    return dict(line.split("=", 1) for line in path.read_text().split())


def mysql_env(password=None):
    env = {"PATH": os.environ.get("PATH", "/usr/bin:/bin"), "LD_LIBRARY_PATH": str(MYSQL / "lib"), "LANG": "C.UTF-8"}
    if password:
        env["MYSQL_PWD"] = password
    return env


def mysqld_args(datadir):
    # The options docker-compose.yml passes to mysql:5.7, sized for one shared container.
    return [
        str(MYSQL / "bin/mysqld"), "--no-defaults", "--user=mysql", f"--basedir={MYSQL}", f"--datadir={datadir}",
        f"--plugin-dir={MYSQL}/plugin", f"--lc-messages-dir={MYSQL}/share", f"--character-sets-dir={MYSQL}/share/charsets",
        f"--socket={SOCKET}", f"--pid-file={RUN}/mysql/mysqld.pid", "--secure-file-priv=NULL",
        "--character-set-server=utf8mb4", "--collation-server=utf8mb4_general_ci", "--default-time-zone=+08:00",
        f"--innodb-buffer-pool-size={os.environ.get('MYSQL_BUFFER_POOL', '512M')}",
        "--innodb-log-file-size=256M", "--max-connections=200", "--innodb-flush-log-at-trx-commit=1",
    ]


def sql(statement, password, database=DB, stdin=None):
    """Run SQL as root over the socket. Returns the output without column names."""
    command = [str(MYSQL / "bin/mysql"), "--no-defaults", f"--socket={SOCKET}", "--default-character-set=utf8mb4",
               "-uroot", "-N", "-B"]
    if database:
        command.append(database)
    if stdin is None:
        command += ["-e", statement]
    result = subprocess.run(command, env=mysql_env(password), stdin=stdin, capture_output=True, text=True)
    if result.returncode:
        raise RuntimeError(result.stderr.strip()[-600:])
    return result.stdout.strip()


def spawn(name, command, **kwargs):
    # Own session: a signal to the container's process group must not bypass the ordered shutdown.
    children[name] = subprocess.Popen(command, start_new_session=True, **kwargs)
    return children[name]


def wait_for(what, probe, seconds, process):
    deadline = time.time() + seconds
    while time.time() < deadline:
        if stopping.is_set():
            stop_all()
            sys.exit(0)
        if process.poll() is not None:
            die(f"{what} exited with {process.returncode}")
        try:
            probe()
            return
        except Exception:
            time.sleep(1)
    die(f"{what} did not become ready in {seconds}s")


def stop(name, seconds):
    process = children.pop(name, None)
    if not process or process.poll() is not None:
        return
    process.terminate()
    try:
        process.wait(seconds)
    except subprocess.TimeoutExpired:
        log(f"{name} did not stop in {seconds}s; killing it")
        process.kill()
        process.wait()


def stop_all():
    stop("nginx", 3)
    stop("web", 15)   # Spring graceful shutdown; no new writes after this
    stop("redis", 10)  # flushes the append-only file on SIGTERM
    stop("mysqld", 30)
    os.sync()


def zz_files():
    """The SQL docker-compose.yml loads on a first start, in its order."""
    return re.findall(r"sql/(zz-[a-z-]+\.sql):", (APP / "docker-compose.yml").read_text())


def checksum(name):
    return f"{name} {hashlib.sha256((APP / 'sql' / name).read_bytes()).hexdigest()}"


def start_mysqld(datadir, extra=()):
    return spawn("mysqld", mysqld_args(datadir) + list(extra), env=mysql_env())


def first_boot(passwords):
    """Build the database in a scratch directory and rename it when complete, so an interrupted start repeats."""
    final, scratch = DATA / "mysql", DATA / "mysql.init"
    if final.exists():
        return
    log("first start: creating the database (a few minutes)")
    shutil.rmtree(scratch, ignore_errors=True)
    scratch.mkdir(mode=0o750)
    shutil.chown(scratch, "mysql", "mysql")
    subprocess.run(mysqld_args(scratch) + ["--initialize-insecure"], env=mysql_env(), check=True)
    process = start_mysqld(scratch, ["--skip-networking"])
    wait_for("mysqld", lambda: sql("SELECT 1", None, None), 180, process)
    sql(f"CREATE DATABASE {DB} CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;"
        f"CREATE USER 'aid'@'127.0.0.1' IDENTIFIED BY '{passwords['DB']}';"
        f"GRANT ALL ON {DB}.* TO 'aid'@'127.0.0.1';", None, None)
    # aid-init.sql is the complete baseline; sql/v*.sql are upgrades and fail on top of it.
    for name in ["aid-init.sql", *zz_files()]:
        log(f"loading {name}")
        with open(APP / "sql" / name, "rb") as source:
            sql(None, None, stdin=source)
    (DATA / "config" / "sql-applied").write_text("".join(checksum(n) + "\n" for n in zz_files()))
    sql(f"ALTER USER 'root'@'localhost' IDENTIFIED BY '{passwords['MYSQL_ROOT']}'", None, None)
    stop("mysqld", 120)
    scratch.rename(final)


def secure_admin(root):
    """The schema ships admin/admin123. Runs before the backend; re-runs when the secret changes."""
    password = os.environ["SMARTDRAMA_ADMIN_PASSWORD"]
    seed = re.search(r"^INSERT INTO `sys_user` VALUES \(1,.*?(\$2[aby]\$\d\d\$[A-Za-z./0-9]{53})",
                     (APP / "sql" / "aid-init.sql").read_text(), re.M)
    if not seed:
        die("cannot read the seed admin password hash")
    current = sql("SELECT password FROM sys_user WHERE user_id=1", root)
    if not current:
        die("admin account not found: the schema import failed")
    marker = DATA / "config" / "admin-password"
    fingerprint = hashlib.scrypt(password.encode(), salt=os.environ["SMARTDRAMA_TOKEN_SECRET"].encode(),
                                 n=2 ** 14, r=8, p=1).hex()
    if current != seed.group(1) and marker.exists() and marker.read_text() == fingerprint:
        return
    hashed = subprocess.run(["htpasswd", "-niBC", "10", "admin"], input=password + "\n", capture_output=True,
                            text=True, check=True).stdout.strip().split(":", 1)[1]
    sql(f"UPDATE sys_user SET password='{hashed}', pwd_update_date=NOW() WHERE user_id=1", root)
    marker.write_text(fingerprint)
    log("admin password set from SMARTDRAMA_ADMIN_PASSWORD")


def apply_changed_sql(root):
    """zz-*.sql are safe to re-run; apply the ones a new image changed (as beam-vm-install.sh update does)."""
    marker = DATA / "config" / "sql-applied"
    applied = set(marker.read_text().splitlines()) if marker.exists() else set()
    for name in zz_files():
        if checksum(name) not in applied:
            log(f"applying {name}")
            with open(APP / "sql" / name, "rb") as source:
                sql(None, root, stdin=source)
    marker.write_text("".join(checksum(n) + "\n" for n in zz_files()))


def render_nginx():
    env = dict(os.environ, NGINX_BACKEND_ORIGIN="http://127.0.0.1:8080")
    env.setdefault("NGINX_READ_TIMEOUT_SECONDS", "3600")

    def render(kind):
        text = subprocess.run(["sh", "/opt/aid-nginx/render.sh", kind], env=env, capture_output=True, text=True,
                              check=True).stdout
        # "$scheme" and "$server_port" describe the plain-HTTP hop inside Beam, not what the browser used.
        return text.replace("X-Forwarded-Proto $scheme", "X-Forwarded-Proto $aid_scheme") \
                   .replace("$aid_realtime_port $server_port", "$aid_realtime_port $aid_port")

    (RUN / "public.conf").write_text(render("public"))
    host = os.environ.get("AID_ADMIN_HOST", "").strip().lower()
    server = RUN / "admin-server.conf"
    server.unlink(missing_ok=True)
    if host:
        if not re.fullmatch(r"[a-z0-9.-]+", host):
            die("AID_ADMIN_HOST must be a host name")
        (RUN / "admin.conf").write_text(render("admin"))
        server.write_text(
            f"server {{ listen 8000; server_name {host}; include /run/aid/admin.conf;\n"
            "  root /usr/share/nginx/aid/admin-dist; index index.html;\n"
            "  location / { try_files $uri $uri/ /index.html; } }\n")


def dump(root, reason):
    """A consistent SQL copy outside the disk. Disk snapshots of a running MySQL are only crash-consistent."""
    try:
        target = BACKUPS if BACKUPS.is_dir() else DATA / "dumps"
        target.mkdir(parents=True, exist_ok=True)
        name = target / f"aid-{time.strftime('%Y%m%d-%H%M%S', time.gmtime())}.sql.gz"
        temp = name.with_suffix(".tmp")
        command = [str(MYSQL / "bin/mysqldump"), "--no-defaults", f"--socket={SOCKET}", "-uroot",
                   "--single-transaction", "--routines", "--triggers", "--default-character-set=utf8mb4", DB]
        process = subprocess.Popen(command, env=mysql_env(root), stdout=subprocess.PIPE, start_new_session=True)
        with gzip.open(temp, "wb", compresslevel=3) as out:
            shutil.copyfileobj(process.stdout, out)
        if process.wait():
            temp.unlink(missing_ok=True)
            raise RuntimeError(f"mysqldump exited with {process.returncode}")
        temp.rename(name)
        for old in sorted(target.glob("aid-*.sql.gz"))[:-int(os.environ.get("AID_BACKUP_KEEP", "14"))]:
            old.unlink()
        log(f"database dump ({reason}): {name}")
    except Exception as error:  # a failed copy must not stop the app
        log(f"database dump failed: {error}")


# Work that only moves while this container runs. Rows idle longer than AID_KEEPWARM_MAX_HOURS do not count,
# so one stuck task cannot keep the container (and its bill) running for ever.
ACTIVE = {
    "aid_media_task": "status IN ('PENDING','PROCESSING')",
    "aid_extract_task": "status IN ('PENDING','PROCESSING') AND del_flag='0'",
    "aid_audio_record": "status='PROCESSING' AND del_flag='0'",
    "aid_gen_record": "status=0 AND del_flag='0'",
    "aid_storyboard_batch": "status IN ('PENDING','PROCESSING') AND del_flag='0'",
    "aid_storyboard_shot_group_plan": "status IN ('PENDING','PROCESSING') AND del_flag='0'",
    "aid_episode_editor": "export_status=1 AND del_flag='0'",
}


def active_jobs(root):
    hours = int(os.environ.get("AID_KEEPWARM_MAX_HOURS", "6"))
    total = 0
    for table, condition in ACTIVE.items():
        try:
            total += int(sql(f"SELECT COUNT(*) FROM {table} WHERE {condition} AND "
                             f"COALESCE(update_time, create_time) > NOW() - INTERVAL {hours} HOUR", root))
        except Exception as error:
            log(f"keep-warm: cannot read {table}: {error}")
    return total


def keep_warm(root):
    """Beam stops a Pod with no connections, and the app's pollers stop with it. While jobs are active,
    request our own public address."""
    url = (os.environ.get("AID_KEEPWARM_URL") or os.environ.get("AID_PUBLIC_URL", "")).rstrip("/")
    if not url:
        log("keep-warm is OFF: set AID_KEEPWARM_URL or AID_PUBLIC_URL; jobs stall while the container sleeps")
    busy, last_dump = False, time.time()
    while not stopping.wait(int(os.environ.get("AID_KEEPWARM_INTERVAL_SECONDS", "30"))):
        jobs = active_jobs(root)
        if jobs and url:
            try:
                urllib.request.urlopen(url + "/healthz", timeout=20).close()
            except Exception as error:
                log(f"keep-warm request failed: {error}")
        if bool(jobs) != busy:
            log(f"keep-warm: {jobs} active job(s)")
        if (busy and not jobs) or time.time() - last_dump > 6 * 3600:
            dump(root, "jobs finished" if busy else "periodic")
            last_dump = time.time()
        busy = bool(jobs)


# aid-studio's official style and asset pictures (used with the publisher's permission), as import-sample-media.sh.
SAMPLE_MEDIA_URL = ("https://atomgit.com/shijue-aid/aid-studio/releases/download/v3.0.0/"
                    "aid-official-assets_1.0.0-beta.2.tar.gz")
SAMPLE_MEDIA_SHA256 = "92467930753bf8c3958908b71a4474b9705f3181d8c36810e0f40e894c3713d8"


def install_sample_media():
    """Downloads once into the durable disk. A failure only leaves pictures missing; the next start retries."""
    marker = DATA / "config" / "sample-media"
    if marker.exists() and marker.read_text() == SAMPLE_MEDIA_SHA256:
        return
    archive = DATA / "sample-media.tar.gz"
    try:
        log("sample media: downloading (about 650 MB, once)")
        digest = hashlib.sha256()
        with urllib.request.urlopen(SAMPLE_MEDIA_URL, timeout=120) as response, open(archive, "wb") as out:
            while chunk := response.read(1 << 20):
                digest.update(chunk)
                out.write(chunk)
        if digest.hexdigest() != SAMPLE_MEDIA_SHA256:
            raise ValueError("checksum mismatch")
        count = 0
        with tarfile.open(archive, "r|gz") as bundle:
            for member in bundle:
                _, found, name = member.name.partition("/files/aid/")
                # Chinese voice clips are left out.
                if not found or not member.isfile() or ".." in name.split("/") or name.endswith(".mp3"):
                    continue
                target = DATA / "uploadPath" / "aid" / name
                target.parent.mkdir(parents=True, exist_ok=True)
                with bundle.extractfile(member) as source, open(target, "wb") as out:
                    shutil.copyfileobj(source, out)
                count += 1
        if not count:
            raise ValueError("no files in the archive")
        marker.write_text(SAMPLE_MEDIA_SHA256)
        log(f"sample media: {count} files installed")
    except Exception as error:  # never stop the app over sample pictures
        log(f"sample media: not installed ({error})")
    finally:
        archive.unlink(missing_ok=True)


def main():
    signal.signal(signal.SIGTERM, lambda *_: stopping.set())
    signal.signal(signal.SIGINT, lambda *_: stopping.set())
    required_secrets()
    shutil.rmtree(RUN, ignore_errors=True)  # stale sockets and pid files
    RUN.mkdir(parents=True, exist_ok=True)
    RUN.chmod(0o755)
    (RUN / "mysql").mkdir(exist_ok=True)
    shutil.chown(RUN / "mysql", "mysql", "mysql")
    for name in ("config", "redis", "uploadPath", "uploadPath-private", "logs", "updater"):
        (DATA / name).mkdir(parents=True, exist_ok=True)
    (DATA / "config").chmod(0o700)
    DATA.chmod(0o755)  # mysqld runs as its own user
    render_nginx()
    # Public port first: the static pages answer while the database and backend start.
    nginx = spawn("nginx", ["nginx", "-c", str(APP / "nginx.conf"), "-g", "daemon off;"])
    time.sleep(1)
    if nginx.poll() is not None:
        die("nginx did not start")
    passwords = internal_passwords()
    root = passwords["MYSQL_ROOT"]
    first_boot(passwords)

    subprocess.run(["chown", "-R", "mysql:mysql", str(DATA / "mysql")], check=True)
    mysqld = start_mysqld(DATA / "mysql", ["--bind-address=127.0.0.1", "--skip-name-resolve"])
    wait_for("mysqld", lambda: sql("SELECT 1", root), 600, mysqld)  # includes crash recovery
    secure_admin(root)
    apply_changed_sql(root)

    redis = spawn("redis", ["redis-server", "-"], stdin=subprocess.PIPE)
    redis.stdin.write((f"bind 127.0.0.1\nport 6379\ndir {DATA}/redis\nappendonly yes\nappendfsync everysec\n"
                       "maxmemory 512mb\nmaxmemory-policy noeviction\n"
                       f"requirepass {passwords['REDIS']}\n").encode())
    redis.stdin.close()
    redis_env = dict(os.environ, REDISCLI_AUTH=passwords["REDIS"])
    wait_for("redis", lambda: subprocess.run(["redis-cli", "ping"], env=redis_env, capture_output=True,
                                             text=True).stdout.index("PONG"), 120, redis)

    env = {k: v for k, v in os.environ.items() if k != "SMARTDRAMA_ADMIN_PASSWORD"}
    env.update({
        "TZ": "Asia/Shanghai", "LANG": "C.UTF-8", "LC_ALL": "C.UTF-8",
        "DB_HOST": "127.0.0.1", "DB_PORT": "3306", "DB_NAME": DB, "DB_USERNAME": "aid", "DB_PASSWORD": passwords["DB"],
        "REDIS_HOST": "127.0.0.1", "REDIS_PORT": "6379", "REDIS_PASSWORD": passwords["REDIS"],
        "TOKEN_SECRET": os.environ["SMARTDRAMA_TOKEN_SECRET"],
        "AID_PROFILE": f"{DATA}/uploadPath",
        "CANVAS_PUBLICATION_STORAGE_ROOT": f"{DATA}/uploadPath-private/canvas-publication",
        "LOG_PATH": f"{DATA}/logs",
        "AID_FFMPEG_PATH": "/opt/aid-ffmpeg/current/ffmpeg", "AID_FFPROBE_PATH": "/opt/aid-ffmpeg/current/ffprobe",
        "SERVER_ADDRESS": "127.0.0.1", "SERVER_PORT": "8080",
        "SERVER_FORWARD_HEADERS_STRATEGY": "native", "SERVER_TOMCAT_REMOTEIP_PORT_HEADER": "X-Forwarded-Port",
        "ROCKETMQ_ENABLED": "false",
    })
    env.setdefault("AID_CLERK_ENABLED", "true")
    options = os.environ.get("JAVA_OPTS", "-Xms512m -Xmx2g -XX:+UseG1GC").split()
    # No online updater: it would install upstream releases over this build.
    web = spawn("web", ["java", *options, "-jar", "/app/aid-admin.jar"], env=env, cwd=str(DATA))
    wait_for("the backend", lambda: urllib.request.urlopen("http://127.0.0.1:8080/auth/clerk/config",
                                                           timeout=5).close(), 600, web)
    log("ready on port 8000")
    if not os.environ.get("AID_CLERK_INSTANCES"):
        log("nobody can sign in: AID_CLERK_INSTANCES is empty")
    threading.Thread(target=keep_warm, args=(root,), daemon=True).start()
    threading.Thread(target=install_sample_media, daemon=True).start()

    while not stopping.wait(2):
        for name, process in list(children.items()):
            if process.poll() is not None:
                die(f"{name} exited with {process.returncode}")
    log("stopping")
    stop("nginx", 3)
    stop("web", 15)
    dump(root, "shutdown")  # seconds for a small database
    stop_all()
    log("stopped")


if __name__ == "__main__":
    main()
