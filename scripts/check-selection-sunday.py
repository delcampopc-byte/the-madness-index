"""Check official fields offline against the reviewed 2011–26 input ledger."""
import csv
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal as D, ROUND_HALF_UP
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
AUDIT = ROOT / "docs" / "selection-sunday"
SEASONS = set(range(2011, 2027)) - {2020}
METRICS = (
    "% of Points from 2|% of Points from 3|% of Points from FT|True Shooting %|"
    "3P%|3P Rate|eFG|FT|FTR|Tempo|Effective Possession Ratio|Extra Scoring Chances/game|"
    "Non-blocked 2pt %|ORB %|DRB %|TO%|Opp. 3P%|Opp. 3P Rate|Block %|Def. eFG%|"
    "Steals per Possession|Opp. Asst./Poss|Opp. TO/poss|Opp. FTA/FGA|"
    "Close Game Win %|Win%|Q1W|Q1L|Q2W|Q2L|Q3W|Q3L|Q4W|Q4L|Strength of Schedule"
).split("|")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def ratio(n, d):
    require(d > 0, f"Invalid denominator {d}")
    return (D(n) / D(d)).quantize(D(".001"), rounding=ROUND_HALF_UP)


def calculate(row):
    """Use integer totals. One possession equals 80 units in p80."""
    def take(columns):
        return [int(row[name]) for name in columns.split()]

    gp, wins, cg, cw = take("GP won CG CW")
    score, fgm, fga, threes, three_att, ftm, fta = take("Score FGM FGA FGM3 FGA3 FTM FTA")
    opp, ofgm, ofga, ot, ota, oft, ofta, blk, oblk = take("oScore oFGM oFGA oFGM3 oFGA3 oFTM oFTA Blk oBlk")
    orb, drb, oor, odr, to, oto, steals, assists = take("OR DR oOR oDR TO oTO Stl oAst")
    fa, ft, ofa, oft_att = take("pFGA pFTA poFGA poFTA")
    require(0 <= cw <= cg <= gp and cw <= wins <= gp and cg - cw <= gp - wins, "Invalid record")
    require(score == 2*fgm + threes + ftm and opp == 2*ofgm + ot + oft, "Point totals disagree")
    require(0 <= threes <= three_att <= fga and 0 <= ot <= ota <= ofga, "Invalid threes")
    require(0 <= fgm-threes <= fga-three_att and 0 <= ofgm-ot <= ofga-ota, "Invalid twos")
    require(0 <= ftm <= fta and 0 <= oft <= ofta, "Invalid free throws")
    p80 = 40*(fa + ofa - orb - oor + to + oto) + 19*(ft + oft_att)
    pairs = [
        (2*(fgm-threes), score), (3*threes, score), (ftm, score), (40*score, 40*fga+19*fta),
        (threes, three_att), (three_att, fga), (2*fgm+threes, 2*fga), (ftm, fta), (fta, fga),
        (p80, 80*gp), (p80+80*(orb-to), p80), (orb-to+oto-oor, gp),
        (fgm-threes, fga-three_att-oblk), (orb, orb+odr), (drb, drb+oor), (80*to, p80),
        (ot, ota), (ota, ofga), (blk, ofga), (2*ofgm+ot, 2*ofga),
        (80*steals, p80), (80*assists, p80), (80*oto, p80), (ofta, ofga), (cw, cg), (wins, gp)
    ]
    quads = [int(row[k]) for k in METRICS[26:34]]
    require(min(quads) >= 0 and sum(quads[1::2]) == gp-wins, "Invalid quadrant losses")
    exclusions = {("2012", "Michigan State"): 1, ("2012", "Colorado State"): 1, ("2014", "SF Austin"): 2}
    require(sum(quads[::2]) + exclusions.get((row["Season"], row["Team"]), 0) == wins,
            "Invalid quadrant wins")
    sos = int(row["SOS"])
    require(1 <= sos <= 365, "Invalid schedule rank")
    if row["SOS_status"] == "verified":
        require(sos == int(row["dated_SOS"]), "ESPN snapshot mismatch")
    else:
        require(row["SOS_status"] == "held", "Unknown schedule status")
    return [ratio(n, d) for n, d in pairs] + quads + [sos]


def read_tsv(name):
    with (AUDIT / (name + ".tsv")).open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f, delimiter="\t"))


def check_sources(ref):
    # Reconstruct the provider's own totals before applying any game corrections.
    changes = defaultdict(list)
    for event in read_tsv("adjustments"):
        key = (int(event["Season"]), event["Team"])
        require(key in ref, f"Unknown adjustment {key}")
        if event["Family"] == "possession":
            changes[key].append(event)
    sunday = {int(r["Season"]): date.fromisoformat(r["Sunday"]) for r in read_tsv("seasons")}
    seen = set()
    for row in read_tsv("provider-check"):
        key = (int(row["Season"]), row["Team"])
        require(key not in seen and key in ref, f"Unexpected provider row {key}")
        seen.add(key)
        target = ref[key]
        end = sunday[key[0]]
        require(end.weekday() == 6 and date.fromisoformat(row["Page"]) == end + timedelta(days=1),
                f"Unexpected snapshot date {key}")
        require(date.fromisoformat(target["last_game"]) <= end, f"Late game {key}")
        gp = int(row["GP"])
        require(gp == int(target["GP"]), f"Game count differs {key}")
        counts = {}
        for stat in "OR DR oOR oDR TO oTO Stl oAst FGA FTA oFGA oFTA".split():
            estimate = D(row[stat]) * gp
            require(abs(estimate - round(estimate)) < D(".004"), f"Invalid count {key} {stat}")
            counts[stat] = round(estimate)
        c = counts
        pos = D(c["FGA"] + c["oFGA"] - c["OR"] - c["oOR"] + c["TO"] + c["oTO"])
        pos = (pos + D(".475") * (c["FTA"] + c["oFTA"])) / 2
        extra = c["OR"] - c["TO"] + c["oTO"] - c["oOR"]
        rates = [pos/gp, 1 + (c["OR"] - c["TO"])/pos, D(extra)/gp,
                 D(c["OR"])/(c["OR"] + c["oDR"]), D(c["DR"])/(c["DR"] + c["oOR"]),
                 c["TO"]/pos, c["Stl"]/pos, c["oAst"]/pos, c["oTO"]/pos]
        for idx, rate in zip([9, 10, 11, 13, 14, 15, 20, 21, 22], rates, strict=True):
            require(abs(rate - D(row[METRICS[idx]])) < D(".00006"),
                    f"Direct rate differs {key} {METRICS[idx]}")
        for change in changes[key]:
            k = change["Count"]
            require(c[k] == int(change["Before"]), f"Wrong source count {key} {k}")
            c[k] = int(change["After"])
        for k, value in c.items():
            field = "p" + k if k in ("FGA", "FTA", "oFGA", "oFTA") else k
            require(int(target[field]) == value, f"Adjustment differs {key} {k}")
    require(seen == set(ref), "Incomplete provider coverage")
    print("Reproduced 8,640 dated rates and checked all possession adjustments.")


def main():
    with (AUDIT / "inputs.tsv").open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f, delimiter="\t"))
    ref = {(int(r["Season"]), r["Team"]): r for r in rows}
    require(len(ref) == len(rows) == 960, "Unexpected or duplicate ledger keys")
    check_sources(ref)
    source = ROOT / "data" / "csvs"
    require({f.name for f in source.glob("*.csv")} == {f"mi_{y}_official.csv" for y in SEASONS},
            "Official season file set changed. Review the audit scope.")
    errors = []
    for year in sorted(SEASONS):
        slots = set()
        with (source / f"mi_{year}_official.csv").open(encoding="utf-8-sig", newline="") as f:
            reader = csv.reader(f)
            header = [v.strip() for v in next(reader)]
            require(header[:38] == ["Team", "Seed", "Region"] + METRICS and not any(header[38:]), str(year))
            for line in reader:
                if not any(c.strip() for c in line):
                    continue
                team, seed, region = [c.strip() for c in line[:3]]
                key = (year, team)
                require(key in ref and len(line) >= 38 and not any(line[38:]), f"Unexpected row {key}")
                row = ref.pop(key)
                require((seed, region) == (row["Seed"], row["Region"]), f"Bracket position changed {key}")
                slots.add((region, int(seed)))
                for metric, actual, expected in zip(METRICS, line[3:38], calculate(row), strict=True):
                    if D(actual) != expected:
                        errors.append(f"{year} {team} {metric} expected {expected}, got {actual}")
        require(slots == {(r, n) for r in ("South", "Midwest", "East", "West") for n in range(1, 17)},
                f"Bad field {year}")
    require(not ref, f"Missing rows {list(ref)[:3]}")
    require(not errors, "\n".join(errors[:20]))
    held = sum(r["SOS_status"] == "held" for r in rows)
    print(f"Matched 960 rows and 33,600 statistical cells. {held} schedule ranks held at prior values.")
    print("This checks calculations and data integrity. It does not certify historical source completeness.")
    attempts = len(read_tsv("attempt-review"))
    boxes = sum(r["Decision"] == "held" for r in read_tsv("box-review"))
    follow_up = read_tsv("game-review")
    require(len(follow_up) == sum(int(r["matched_neither"]) for r in rows), "Incomplete score follow-up")
    missing = sum(not r["ESPN_game"] for r in follow_up)
    if "--require-complete" in sys.argv and (held or attempts or boxes or missing):
        raise SystemExit(f"Review remains open for {held} ranks, {attempts} attempt counts, "
                         f"{boxes} box decisions and {missing} missing cross-checks. Counts overlap.")


if __name__ == "__main__":
    main()
