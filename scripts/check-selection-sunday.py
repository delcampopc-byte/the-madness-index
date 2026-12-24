"""Check the historical field against the Build 50 decision register."""
from collections import Counter
from datetime import date
from hashlib import sha256
from pathlib import Path
import csv

root = Path(__file__).resolve().parents[1] / 'data'
audit = root / 'audit' / 'selection-sunday'


def read(path):
    with path.open(encoding='utf8', newline='') as file:
        return list(csv.DictReader(file))


def require(condition, message):
    if not condition:
        raise ValueError(message)


def indexed(path, *keys):
    rows = read(audit / path)
    index = {tuple(row[key] for key in keys): row for row in rows}
    require(len(index) == len(rows), f'Duplicate keys in {path}')
    return index


sources = indexed('sources.csv', 'source')
schedule = indexed('schedule.csv', 'year', 'team')
decisions = indexed('decisions.csv', 'year', 'team', 'metric')
seasons = indexed('seasons.csv', 'year')
require(len(seasons) == 15 and len(schedule) == 960, 'Incomplete coverage')
require(len(decisions) == 4269, 'Incomplete audit')
seen, changes = set(), set()
for (year,), summary in seasons.items():
    cutoff = date.fromisoformat(summary['cutoff'])
    require(cutoff.weekday() == 6 and cutoff.year == int(year) and cutoff.month == 3, year)
    field = root / 'csvs' / f'mi_{year}_official.csv'
    normalized = field.read_bytes().replace(b'\r\n', b'\n').replace(b'\n', b'\r\n')
    require(sha256(normalized).hexdigest() == summary['sha256'], f'Field changed in {year}')
    counts = Counter()
    for raw in read(field):
        row = {k.strip(): v.strip() for k, v in raw.items()}
        team = row['Team']
        if not team:
            continue
        key = year, team
        require(key not in seen, key)
        seen.add(key)
        rank = schedule[key]
        require(row['Strength of Schedule'] == rank['datedTeamRankings'], key)
        require(rank['source'] == year + '-34-1', key)
        require(1 <= int(row['Strength of Schedule']) <= 400, key)
        for metric, value in row.items():
            cell = year, team, metric
            if cell not in decisions:
                continue
            changes.add(cell)
            decision = decisions[cell]
            action = decision['decision']
            require(action in {'apply','schedule-fallback','rounding-review','source-review','quadrant-review'}, cell)
            apply = action in {'apply','schedule-fallback'}
            require(value == decision['candidate' if apply else 'original'], cell)
            counts[('schedule' if action == 'schedule-fallback' else 'applied') if apply else 'held'] += 1
            source = sources[decision['source'],]
            if apply:
                offset = 2 if year == '2026' and metric == 'Block %' else 1
                require((date.fromisoformat(source['date']) - cutoff).days == offset, cell)
                require(source['url'].startswith('https://www.teamrankings.com/ncaa-basketball/')
                        and source['url'].endswith('?date=' + source['date']), cell)
    for item in ('applied','schedule','held'):
        require(counts[item] == int(summary[item]), (year, item))
require(seen == set(schedule) and changes == set(decisions), 'Unmatched rows')
print('Review snapshot matches the decisions for all 960 team records. Cutoff certification remains open.')
