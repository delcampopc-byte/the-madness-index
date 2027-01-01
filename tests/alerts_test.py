"""Rehearse notification delivery entirely in memory."""
from contextlib import redirect_stdout
from io import StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from ops.notify import notify


class Alerts(unittest.TestCase):
    @patch('ops.notify.HTTPSConnection')
    def test_trigger_destination_and_failure(self, connection):
        with TemporaryDirectory() as temp, redirect_stdout(StringIO()) as log:
            summary = Path(temp) / 'report.md'
            checks = dict(availability=dict(result='success'), journey=dict(result='skipped'),
                          artwork=dict(result='skipped'))
            env = dict(GITHUB_STEP_SUMMARY=str(summary), GITHUB_REPOSITORY='test/example',
                       GITHUB_RUN_ID='42', CHECKS=json.dumps(checks))
            notify(env)
            self.assertFalse(summary.exists())
            checks['availability']['result'] = 'failure'
            env['CHECKS'] = json.dumps(checks)
            notify(env)
            self.assertIn('GitHub Actions notifications only', summary.read_text())
            connection.assert_not_called()
            env['MI_ALERT_WEBHOOK'] = 'https://example.invalid/private?key=secret'
            handler = connection.return_value
            response = handler.getresponse.return_value
            response.status = 204
            notify(env)
            connection.assert_called_once_with('example.invalid', None, timeout=10)
            method, path, data, headers = handler.request.call_args.args
            self.assertEqual((method, path), ('POST', '/private?key=secret'))
            self.assertEqual(headers['Content-Type'], 'application/json')
            self.assertIn('(availability). Review https://github.com/test/example/actions/runs/42',
                          json.loads(data)['text'])
            self.assertIn('::error', log.getvalue())
            response.status = 302
            with self.assertRaisesRegex(SystemExit, 'delivery failed'):
                notify(env)
            env['MI_ALERT_WEBHOOK'] = 'http://example.invalid/secret'
            with self.assertRaisesRegex(SystemExit, 'delivery failed'):
                notify(env)
            self.assertEqual(handler.request.call_count, 2)
            self.assertNotIn('secret', log.getvalue() + summary.read_text() + data)
