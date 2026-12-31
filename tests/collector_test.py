"""Behavior checks for the optional WSGI endpoint, with no network dependency."""
from io import BytesIO
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from contextlib import closing

from ops.count import application, database


class Collector(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        settings = patch.dict(os.environ, MI_COUNTS_DB=str(Path(directory.name) / 'counts.db'))
        settings.start()
        self.addCleanup(settings.stop)

    def send(self, event='forecast', other=None, **env):
        data = json.dumps(dict(event=event, build='72', **(other or {}))).encode()
        request = {
            'HTTP_ORIGIN': 'https://themadnessindex.com', 'PATH_INFO': '/_mi/count',
            'REQUEST_METHOD': 'POST', 'CONTENT_TYPE': 'application/json',
            'CONTENT_LENGTH': str(len(data)), 'wsgi.input': BytesIO(data), **env
        }
        status = []
        self.assertEqual(application(request, lambda s, h: status.append(s)), [b''])
        return int(status[0].split()[0])

    def test_aggregate_only(self):
        self.assertEqual(self.send(), 204)
        self.assertEqual(self.send(), 204)
        self.assertEqual(self.send('script_error'), 204)
        self.assertEqual(self.send(HTTP_SEC_GPC='1'), 204)
        self.assertEqual(self.send(HTTP_DNT='1'), 204)
        self.assertEqual(self.send('unknown'), 400)
        self.assertEqual(self.send(other={'detail': 'private'}), 400)
        self.assertEqual(self.send(HTTP_ORIGIN='https://elsewhere.example'), 403)
        self.assertEqual(self.send(REQUEST_METHOD='GET'), 404)
        self.assertEqual(self.send(CONTENT_LENGTH='1000'), 400)
        with closing(database()[0]) as db:
            self.assertEqual(list(db.execute('SELECT event,total FROM counts ORDER BY event')),
                             [('forecast', 2), ('script_error', 1)])
            self.assertEqual([row[1] for row in db.execute('PRAGMA table_info(counts)')],
                             ['day', 'build', 'event', 'total'])
            db.execute("INSERT INTO counts VALUES ('2000-01-01','1','entry',1)")
            db.commit()
        with closing(database()[0]) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM counts').fetchone()[0], 2)
