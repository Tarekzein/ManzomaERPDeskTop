#!/usr/bin/env python3
"""Build a ready company from the files made by convert_mostafa_data.py.

    python3 Script/build_company.py [--data Script/output] [--out Script/build]

It creates an empty company, uploads every file through the same import
endpoints the program uses, checks the result against summary.json, and writes

    Script/build/company.zip   a normal company backup (the program can import it)
    Script/build/login.txt     the administrator name and first password

Both hold private data; Script/build/ is ignored by git. Standard library only.

To make the Windows installer that already contains this company, save its
activation key in Script/build/activation-key.txt, then:

    cd desktop && npm run dist:win -- --starter=../Script/build

The installer appears in Script/build/installer/.
"""
from __future__ import annotations

import argparse
import base64
import csv
import datetime as dt
import json
import os
import platform
import re
import secrets
import shutil
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND = ROOT / 'backend'


def bundled_php() -> str:
    system = {'Darwin': 'darwin', 'Windows': 'win32'}.get(platform.system(), 'linux')
    arch = 'arm64' if platform.machine().lower() in ('arm64', 'aarch64') else 'x64'
    path = ROOT / 'desktop/resources/php' / f'{system}-{arch}' / ('php.exe' if system == 'win32' else 'php')
    return str(path) if path.exists() else (shutil.which('php') or sys.exit('PHP was not found. Run "npm run fetch:php" in desktop/.'))


class Company:
    def __init__(self, php: str, work: Path):
        self.php, self.work, self.token, self.server = php, work, None, None
        storage = work / 'storage'
        for name in ('app', 'logs', 'bootstrap', 'framework/cache/data', 'framework/sessions', 'framework/views'):
            (storage / name).mkdir(parents=True)
        (work / 'backups').mkdir()
        self.database = work / 'company.sqlite'
        self.database.touch()
        with socket.socket() as probe:
            probe.bind(('127.0.0.1', 0))
            self.port = probe.getsockname()[1]
        # The same settings the desktop uses for a local company (desktop/src/main/backend.ts).
        self.env = {key: value for key, value in os.environ.items() if not re.match(r'(ERP|DB|APP)_', key)} | {
            'APP_ENV': 'production', 'APP_DEBUG': 'false', 'APP_LOCALE': 'ar', 'APP_URL': f'http://127.0.0.1:{self.port}',
            'APP_KEY': 'base64:' + base64.b64encode(secrets.token_bytes(32)).decode(),
            'DB_CONNECTION': 'sqlite', 'DB_DATABASE': str(self.database), 'DB_URL': '', 'DB_BUSY_TIMEOUT': '10000', 'DB_JOURNAL_MODE': 'WAL',
            'ERP_STORAGE_PATH': str(storage), 'ERP_BACKUP_PATH': str(work / 'backups'), 'ERP_MULTI_COMPANY': 'false',
            'ERP_CONTROL_ENABLED': 'false', 'ERP_LICENSE_ENFORCE': 'false', 'ERP_COMPANY_FROZEN': '0',
            'LOG_CHANNEL': 'single', 'LOG_LEVEL': 'warning', 'CACHE_STORE': 'file', 'SESSION_DRIVER': 'array', 'QUEUE_CONNECTION': 'sync', 'BCRYPT_ROUNDS': '10',
            **{f'APP_{name.upper()}_CACHE': str(storage / 'bootstrap' / f'{name}.php') for name in ('services', 'packages', 'config', 'routes', 'events')},
        }

    def artisan(self, *arguments: str, **env: str) -> dict:
        run = subprocess.run([self.php, str(BACKEND / 'artisan'), *arguments, '--no-interaction'], cwd=BACKEND, env=self.env | env, capture_output=True, text=True, encoding='utf-8')
        lines = [line for line in run.stdout.splitlines() if line.startswith('{')]
        if run.returncode or not lines:
            sys.exit(f'{arguments[0]} failed:\n{run.stdout[-2000:]}{run.stderr[-2000:]}')
        return json.loads(lines[-1])

    def start(self) -> None:
        router = BACKEND / 'vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php'
        self.server = subprocess.Popen([self.php, '-S', f'127.0.0.1:{self.port}', str(router)], cwd=BACKEND / 'public', env=self.env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                socket.create_connection(('127.0.0.1', self.port), 1).close()
                return
            except OSError:
                time.sleep(0.1)
        sys.exit('The local server did not start.')

    def stop(self) -> None:
        if self.server:
            self.server.terminate()
            self.server.wait()
            self.server = None

    def api(self, method: str, path: str, body: dict | None = None) -> dict:
        headers = {'Accept': 'application/json', 'Content-Type': 'application/json', 'X-Locale': 'ar'}
        if self.token:
            headers['Authorization'] = 'Bearer ' + self.token
        request = urllib.request.Request(f'http://127.0.0.1:{self.port}/api{path}', None if body is None else json.dumps(body).encode(), headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=900) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            sys.exit(f'{method} {path} answered {error.code}: {error.read().decode("utf-8", "replace")[:1500]}')

    def upload(self, entity: str, file: Path) -> None:
        """Same as the import screen: check the whole file first, then save it."""
        with file.open(encoding='utf-8-sig', newline='') as handle:
            rows = list(csv.DictReader(handle))
        started = time.time()
        for dry_run in (True, False):
            result = self.api('POST', f'/import/{entity}', {'rows': rows, 'dry_run': dry_run})
            if result['errors'] or result['created'] != len(rows):
                counts = {key: value for key, value in result.items() if key not in ('errors', 'preview')}
                sys.exit(f'{file.name}: {len(rows)} rows sent, {counts}, {len(result["errors"])} refused, first: {result["errors"][:5]}')
        print(f'  {file.name}: {len(rows)} rows ({time.time() - started:.0f} s)', flush=True)


def check(database: Path, expected: dict) -> list[str]:
    """Compare what is stored with what the converter counted."""
    with sqlite3.connect(database) as db:
        one = lambda sql: db.execute(sql).fetchone()[0] or 0
        facts = {
            'customers': (one('select count(*) from parties where is_customer = 1'), expected['customers']),
            'units': (one('select count(*) from customer_units'), expected['units']),
            'products': (one('select count(*) from products'), expected['products']),
            'profiles': (one('select count(*) from maintenance_profiles'), expected['profiles']),
            'stage dates': (one("select count(*) from maintenance_events where kind = 'history'"), expected['stage_dates']),
            'visit notes': (one("select count(*) from maintenance_events where kind = 'note'"), expected['visit_notes']),
            'units without a date': (one('select count(*) from customer_units where installed_on is null'), expected['units_without_any_date']),
            'owed by customers': (round(one("select sum(l.debit - l.credit) from journal_lines l join accounts a on a.id = l.account_id where a.system_key = 'ar'"), 2), expected['opening_balance_total']),
            'customers who owe': (one("select count(distinct l.party_id) from journal_lines l join accounts a on a.id = l.account_id where a.system_key = 'ar'"), expected['customers_with_balance']),
            'stock movements': (one('select count(*) from stock_moves'), 0),
            'damage': (one('select count(*) from pragma_integrity_check where integrity_check <> \'ok\'') + len(db.execute('pragma foreign_key_check').fetchall()), 0),
        }
    for name, (found, wanted) in facts.items():
        print(f'  {"ok " if found == wanted else "BAD"} {name}: {found:,} (expected {wanted:,})')
    return [name for name, (found, wanted) in facts.items() if found != wanted]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--data', type=Path, default=ROOT / 'Script/output')
    parser.add_argument('--out', type=Path, default=ROOT / 'Script/build')
    parser.add_argument('--name', default='وتر تك')
    parser.add_argument('--admin-name', default='مدير النظام')
    parser.add_argument('--admin-username', default='admin')
    parser.add_argument('--today', type=dt.date.fromisoformat, default=dt.date.today(), help='follow-ups are created for dates from this day')
    parser.add_argument('--php', default=None)
    options = parser.parse_args()

    expected = json.loads((options.data / 'summary.json').read_text(encoding='utf-8'))
    units = sorted(options.data.glob('3-customer-units-*.csv'))
    password = os.environ.get('ERP_ADMIN_PASSWORD') or '-'.join(''.join(secrets.choice('abcdefghjkmnpqrstuvwxyz23456789') for _ in range(4)) for _ in range(3))
    work = Path(tempfile.mkdtemp(prefix='company-build-'))
    company = Company(options.php or bundled_php(), work)
    try:
        print(f'Creating {options.name}')
        company.artisan('erp:install', '--json', f'--company={options.name}', f'--admin-name={options.admin_name}', f'--admin-username={options.admin_username}', '--locale=ar', ERP_ADMIN_PASSWORD=password)
        company.start()
        company.token = company.api('POST', '/auth/login', {'username': options.admin_username, 'password': password, 'device_name': 'company-build'})['token']

        print('Uploading')
        company.upload('products', options.data / '1-products.csv')
        with sqlite3.connect(company.database) as db:
            products = dict(db.execute('select code, id from products'))
        for profile in json.loads((options.data / 'maintenance-profiles.json').read_text(encoding='utf-8')):
            company.api('POST', '/maintenance/profiles', {'product_id': products[profile['product_code']], 'name': profile['name'], 'stages': [
                {**{key: value for key, value in stage.items() if key != 'replacement_product_code'}, 'replacement_product_id': products[stage['replacement_product_code']]} for stage in profile['stages']]})
        company.upload('customers', options.data / '2-customers.csv')
        for file in units:
            company.upload('customer-units', file)
        # Years of old due dates stay in the overdue list; reminders start now.
        company.api('PUT', '/settings', {'values': {'maintenance.followups_from': str(options.today)}})
        # Open on the daily screens; the new-company guide stays available in the settings.
        company.api('POST', '/setup-guide', {'action': 'pause'})
        # Leave no signed-in session behind in the copy.
        company.api('POST', '/auth/logout')
        company.stop()

        print('Checking')
        wrong = check(company.database, expected)
        if wrong:
            sys.exit('The company does not match the converted files: ' + ', '.join(wrong))

        backup = Path(company.artisan('erp:backup', '--bundle', '--json')['path'])
        options.out.mkdir(parents=True, exist_ok=True)
        options.out.chmod(0o700)
        shutil.copyfile(backup, options.out / 'company.zip')
        (options.out / 'starter.json').write_text(json.dumps({'name': options.name}, ensure_ascii=False), encoding='utf-8')
        login = options.out / 'login.txt'
        login.write_text(f'{options.name}\nuser: {options.admin_username}\npassword: {password}\n', encoding='utf-8')
        for file in (options.out / 'company.zip', login):
            file.chmod(0o600)
        print(f'Done: {options.out / "company.zip"} ({backup.stat().st_size / 1e6:.1f} MB), sign-in in {login}')
    finally:
        company.stop()
        shutil.rmtree(work, ignore_errors=True)


if __name__ == '__main__':
    main()
