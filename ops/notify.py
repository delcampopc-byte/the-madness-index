"""Dispatch a production failure summary from the default branch only."""
from http.client import HTTPSConnection
import json
import os
from urllib.parse import urlsplit


def post(url, message):
    # Send to the configured destination once. Never follow a redirect or log the URL.
    target = urlsplit(url)
    if target.scheme != 'https' or not target.hostname or target.username or target.fragment:
        raise ValueError('Invalid HTTPS destination')
    conn = HTTPSConnection(target.hostname, target.port, timeout=10)
    try:
        path = (target.path or '/') + ('?' + target.query if target.query else '')
        conn.request('POST', path, json.dumps({'text': message}), {'Content-Type': 'application/json'})
        if not 200 <= conn.getresponse().status < 300:
            raise ValueError('Alert rejected')
    finally:
        conn.close()


def notify(env):
    checks = json.loads(env['CHECKS'])
    failed = [job for job in ('availability', 'journey', 'artwork')
              if checks[job]['result'] == 'failure']
    if not failed:
        return
    link = f"https://github.com/{env['GITHUB_REPOSITORY']}/actions/runs/{env['GITHUB_RUN_ID']}"
    message = f"The Madness Index production check failed ({', '.join(failed)}). Review {link}"
    print('::error title=Production check failed::' + message)
    with open(env['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as report:
        print('## Production check failed\n', message, file=report)
        print('\nCheck the failing step and deployed build. Rerun after recovery.', file=report)
        if not env.get('MI_ALERT_WEBHOOK'):
            print('\nUsing GitHub Actions notifications only.', file=report)
            return
        try:
            post(env['MI_ALERT_WEBHOOK'], message)
        except Exception:
            raise SystemExit('Alert delivery failed. Check the destination and Actions notifications.') from None
        print('\nThe configured webhook accepted the alert.', file=report)


if __name__ == '__main__':
    notify(os.environ)
