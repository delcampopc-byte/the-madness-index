"""Optional first-party WSGI collector. Mount behind HTTPS at /_mi/count only.

Set MI_COUNTS_DB to an absolute path outside the public directory. Run this file
directly for a local aggregate report. There is no web endpoint for reading it.
"""
import argparse
from decimal import Decimal, ROUND_HALF_UP
import json
import os
from pathlib import Path
import re
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta, timezone

EVENTS = frozenset("""
entry setup forecast bracket scorecard save share apply link_copied
script_error resource_error promise_error policy_error
field_error worker_error offline_field storage_error
""".split())


CAMPAIGNS = ('launch', 'matchup', 'bracket', 'other')
STEPS = ('visit', 'tournament', 'comparison', 'explore', 'invest', 'copy_link')


def database():
    path = Path(os.environ['MI_COUNTS_DB']).resolve()
    if path.is_relative_to(Path(__file__).resolve().parents[1]):
        raise ValueError('Store counters outside the web root')
    db = sqlite3.connect(path, timeout=2)
    db.execute('''CREATE TABLE IF NOT EXISTS counts (
        day TEXT, build TEXT, event TEXT, total INTEGER, PRIMARY KEY(day, build, event))''')
    db.execute('''CREATE TABLE IF NOT EXISTS conversions (
        day TEXT, build TEXT, campaign TEXT, event TEXT, total INTEGER,
        PRIMARY KEY(day, build, campaign, event))''')
    today = datetime.now(timezone.utc).date()
    with db:
        cutoff = (today - timedelta(days=29)).isoformat()
        db.execute('DELETE FROM counts WHERE day < ?', (cutoff,))
        db.execute('DELETE FROM conversions WHERE day < ?', (cutoff,))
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
        if not isinstance(payload, dict) or not re.fullmatch('[1-9][0-9]{0,4}', payload.get('build', '')):
            raise ValueError
        event, build = payload.get('event'), payload['build']
        if 'campaign' in payload:
            if (set(payload) != {'build', 'event', 'campaign'} or payload['campaign'] not in CAMPAIGNS
                    or event not in STEPS):
                raise ValueError
        elif set(payload) != {'build', 'event'} or event not in EVENTS:
            raise ValueError
    except (ValueError, TypeError):
        return finish('400 Bad Request')
    db, day = database()
    with closing(db), db:
        if 'campaign' in payload:
            db.execute('''INSERT INTO conversions VALUES (?, ?, ?, ?, 1)
                ON CONFLICT(day,build,campaign,event) DO UPDATE SET total=total+1''',
                       (day, build, payload['campaign'], event))
        else:
            db.execute('''INSERT INTO counts VALUES (?, ?, ?, 1)
                ON CONFLICT(day,build,event) DO UPDATE SET total=total+1''', (day, build, event))
    return finish('204 No Content')


def report(db, campaign, start, end, spend=None):
    """Aggregate observed visits. A repeat comparison in one tab counts once."""
    totals = dict.fromkeys(STEPS, 0)
    totals.update(db.execute('''SELECT event, SUM(total) FROM conversions
        WHERE campaign = ? AND day BETWEEN ? AND ? GROUP BY event''',
                             (campaign, start.isoformat(), end.isoformat())))
    visits, completed = totals['visit'], totals['comparison']
    result = dict(campaign=campaign, start=str(start), end=str(end), **totals)
    result['conversion_percent'] = round(100 * completed / visits, 2) if visits else None
    if spend is not None:
        result['spend'] = str(spend)
        result['cost_per_converted_visit'] = str(
            (spend / completed).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)) if completed else None
    return result


if __name__ == '__main__':
    from datetime import date
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--campaign', choices=CAMPAIGNS)
    parser.add_argument('--start', type=date.fromisoformat)
    parser.add_argument('--end', type=date.fromisoformat)
    parser.add_argument('--spend', type=Decimal, help='Campaign spend during the selected UTC days')
    args = parser.parse_args()
    if args.spend is not None and (not args.spend.is_finite() or args.spend < 0):
        parser.error('Provide a non-negative spend')
    if not args.campaign and (args.start or args.end or args.spend is not None):
        parser.error('Specify --campaign to report conversions')
    today = datetime.now(timezone.utc).date()
    start, end = args.start or today - timedelta(days=29), args.end or today
    if not today - timedelta(days=29) <= start <= end <= today:
        parser.error('Use an ordered range within the last 30 UTC days')
    with closing(database()[0]) as db:
        if args.campaign:
            print(json.dumps(report(db, args.campaign, start, end, args.spend), indent=2))
        else:
            print('UTC day,build,event,total')
            for row in db.execute('SELECT * FROM counts ORDER BY day DESC,build,event'):
                print(*row, sep=',')
