"""Optional first-party WSGI collector. Mount behind HTTPS at /_mi/count only.

Set MI_COUNTS_DB to an absolute path outside the public directory. Run this file
directly for a local aggregate report. There is no web endpoint for reading it.
"""
import json
import os
from pathlib import Path
import re
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta, timezone

EVENTS = frozenset("""
entry setup forecast bracket scorecard save share
script_error resource_error promise_error policy_error
field_error worker_error offline_field storage_error
""".split())


def database():
    path = Path(os.environ['MI_COUNTS_DB']).resolve()
    if path.is_relative_to(Path(__file__).resolve().parents[1]):
        raise ValueError('Store counters outside the web root')
    db = sqlite3.connect(path, timeout=2)
    db.execute('''CREATE TABLE IF NOT EXISTS counts (
        day TEXT, build TEXT, event TEXT, total INTEGER, PRIMARY KEY(day, build, event))''')
    today = datetime.now(timezone.utc).date()
    with db:
        db.execute('DELETE FROM counts WHERE day < ?', ((today - timedelta(days=29)).isoformat(),))
    return db, today.isoformat()


def application(env, respond):
    def finish(status):
        respond(status, [('Cache-Control', 'no-store'), ('Content-Length', '0')])
        return [b'']
    if env.get('REQUEST_METHOD') != 'POST' or env.get('PATH_INFO') != '/_mi/count':
        return finish('404 Not Found')
    if env.get('HTTP_ORIGIN') != 'https://themadnessindex.com':
        return finish('403 Forbidden')
    if env.get('HTTP_SEC_GPC') == '1' or env.get('HTTP_DNT') == '1':
        return finish('204 No Content')
    try:
        size = int(env.get('CONTENT_LENGTH', ''))
        if not 0 < size <= 128 or env.get('CONTENT_TYPE') != 'application/json':
            raise ValueError
        payload = json.loads(env['wsgi.input'].read(size))
        if not isinstance(payload, dict) or set(payload) != {'build', 'event'}:
            raise ValueError
        event, build = payload['event'], payload['build']
        if event not in EVENTS or not re.fullmatch('[1-9][0-9]{0,4}', build):
            raise ValueError
    except (ValueError, TypeError):
        return finish('400 Bad Request')
    db, day = database()
    with closing(db), db:
        db.execute('''INSERT INTO counts VALUES (?, ?, ?, 1)
            ON CONFLICT(day,build,event) DO UPDATE SET total=total+1''', (day, build, event))
    return finish('204 No Content')


if __name__ == '__main__':
    with closing(database()[0]) as db:
        print('UTC day,build,event,total')
        for row in db.execute('SELECT * FROM counts ORDER BY day DESC,build,event'):
            print(*row, sep=',')
