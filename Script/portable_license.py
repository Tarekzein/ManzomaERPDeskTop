#!/usr/bin/env python3
"""Sign a single-computer licence for a private customer build (no activation, any computer).

    python3 Script/portable_license.py --license-id <id from /control> --expires 2033-12-31T21:59:59Z

Writes Script/build/license.json. `npm run dist:win -- --starter=../Script/build` then packs it beside
the company, and the installed program opens that company with no activation key and no internet.
The grant is signed with the issuer's private key, so it cannot be edited, and it is valid only for
its own company id. Keep the company id between rebuilds so a reinstall opens the same data.
"""
from __future__ import annotations

import argparse
import base64
import datetime as dt
import json
import subprocess
import sys
import tempfile
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b'=').decode()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--license-id', required=True, help='the customer licence in /control (for the record)')
    parser.add_argument('--expires', required=True, type=lambda v: dt.datetime.fromisoformat(v.replace('Z', '+00:00')), help='UTC, e.g. 2033-12-31T21:59:59Z')
    parser.add_argument('--issuer', default='https://erpdesk.manzomatech.com')
    parser.add_argument('--key', type=Path, default=ROOT / 'backend/storage/app/control/signing-private.pem')
    parser.add_argument('--build', type=Path, default=ROOT / 'Script/build')
    options = parser.parse_args()

    trusted = (ROOT / 'desktop/resources/license-public-key.pem').read_text().strip()
    public = subprocess.run(['openssl', 'pkey', '-in', str(options.key), '-pubout'], check=True, capture_output=True, text=True).stdout.strip()
    if public != trusted:
        sys.exit('This private key does not match desktop/resources/license-public-key.pem: the program would reject the licence.')
    if options.expires.tzinfo is None or options.expires <= dt.datetime.now(dt.timezone.utc):
        sys.exit('--expires must be a future UTC time, e.g. 2033-12-31T21:59:59Z')

    name = json.loads((options.build / 'starter.json').read_text(encoding='utf-8'))['name']
    out = options.build / 'license.json'
    company = str(uuid.uuid4())
    if out.exists():
        previous = json.loads(base64.urlsafe_b64decode(json.loads(out.read_text())['payload'] + '=='))
        company = previous['company']['id']
    claims = {
        'v': 1, 'kind': 'portable', 'issuer': options.issuer.rstrip('/'), 'license_id': options.license_id,
        'customer_name': name, 'status': 'active', 'mode': 'offline', 'company': {'id': company, 'name': name},
        'issued_at': int(dt.datetime.now(dt.timezone.utc).timestamp()), 'expires_at': int(options.expires.timestamp()),
    }
    payload = b64url(json.dumps(claims, ensure_ascii=False, separators=(',', ':')).encode())
    with tempfile.NamedTemporaryFile() as message:
        message.write(payload.encode())
        message.flush()
        signature = subprocess.run(['openssl', 'dgst', '-sha256', '-sign', str(options.key), message.name], check=True, capture_output=True).stdout
    out.write_text(json.dumps({'payload': payload, 'signature': b64url(signature)}), encoding='utf-8')
    out.chmod(0o600)
    print(f'{out}: {name}, company {company}, valid until {options.expires.isoformat()}')


if __name__ == '__main__':
    main()
