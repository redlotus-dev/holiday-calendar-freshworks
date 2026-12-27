#!/usr/bin/env python3
"""Generate the holiday dates in app/holidays/.

    python3 -m venv /tmp/hol && /tmp/hol/bin/pip install 'holidays==0.111'
    /tmp/hol/bin/python tools/generate_holidays.py

Writes app/holidays/index.json and one <CC>.json per country. The files are
committed, so the app and its tests do not need the package.
Run it again to pick up a new release of the package (new decrees, corrected
dates) or to move YEARS forward.

Per-country file:
  wk     weekend days, 0 = Monday; a subdivision that differs has its own
  names  [{"o": original, "en": .., "pt": .., "es": ..}] ("en"/"pt"/"es" only
         when the package or holiday_names.py translates them)
  y      {year: [[MMDD, kind, name index, flags], ...]}
  sub    {code: {"n": name, "wk": [..], year: {"add": [...], "del": [...]}}}
         as a difference from the national list
kind   P public, O optional, B bank, G government, H half day
flags  "" | "e" estimated | "o" observed (moved off a weekend) | "eo"
"""
import json
import os
import re

import holidays
from holidays import groups

from holiday_names import NAMES

YEARS = range(2026, 2031)
KINDS = [("public", "P"), ("half_day", "H"), ("bank", "B"), ("government", "G"),
         ("optional", "O"), ("de_facto", "O")]
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                   "app", "holidays")
PAREN = r"[(（][^()（）]*[)）]"


def always_show_estimated():
    """Many countries (Saudi Arabia, India, ...) hide the "(estimated)" label of
    dates that follow a lunar calendar. The page must always say so."""
    for name in dir(groups):
        cls = getattr(groups, name)
        init = getattr(cls, "__init__", None)
        code = getattr(init, "__code__", None)
        if code is None or "show_estimated" not in code.co_varnames[:code.co_argcount + code.co_kwonlyargcount]:
            continue

        def forced(self, *args, __init=init, **kw):
            kw["show_estimated"] = True
            __init(self, *args, **kw)
        cls.__init__ = forced


def pick(langs, want):
    """'pt' -> 'pt_BR' when the country is translated into it."""
    exact = {"en": "en_US", "pt": "pt_BR", "es": "es"}[want]
    if exact in langs:
        return exact
    return next((x for x in sorted(langs) if x.split("_")[0] == want), None)


def strip_label(name):
    """Drop the trailing (or, right-to-left, leading) '(estimated)' label.
    India labels some dates twice."""
    out = re.sub(r"\s*" + PAREN + r"\s*$", "", re.sub(r"(\s*" + PAREN + r")\1$", r"\1", name))
    if out == name:
        out = re.sub(r"^\s*" + PAREN + r"\s*", "", name)
    return out.strip() or name


def collect(cc, sub, year, langs):
    """[(MMDD, kind, flags, {o, en, pt, es})] for one country or subdivision."""
    supported = holidays.country_holidays(cc, subdiv=sub).supported_categories
    rows, seen = [], set()
    for cat, kind in KINDS:
        if cat not in supported:
            continue
        def load(lang=None):
            kw = {"language": lang} if lang else {}
            return holidays.country_holidays(cc, subdiv=sub, years=year, categories=(cat,), **kw)
        base = load()
        tr = {}
        for want in ("en", "pt", "es"):
            lang = pick(langs, want)
            if lang:
                tr[want] = load(lang)
        for d in sorted(base):
            if d.year != year or d in seen:
                continue
            original = base.get_list(d)
            lists = {k: v.get_list(d) for k, v in tr.items()}
            for i, name in enumerate(original):
                names = {"o": name}
                for k, lst in lists.items():
                    # get_list sorts nothing: same order in every language
                    if len(lst) == len(original):
                        names[k] = lst[i]
                probe = (name + " " + names.get("en", "")).lower()
                tail = " ".join(re.findall(PAREN, probe))
                est, obs = "estimated" in tail, "observed" in tail
                if est or obs:
                    names = {k: strip_label(v) for k, v in names.items()}
                for k, v in NAMES.get(names.get("en", names["o"]), {}).items():
                    names.setdefault(k, v)
                rows.append((d.strftime("%m%d"), kind, ("e" if est else "") + ("o" if obs else ""),
                             names))
        seen |= {d for d in base if d.year == year}
    return rows


def main():
    always_show_estimated()
    countries = holidays.list_supported_countries(include_aliases=False)
    localized = holidays.list_localized_countries(include_aliases=False)
    os.makedirs(OUT, exist_ok=True)
    for old in os.listdir(OUT):            # LICENSE.txt stays
        if old.endswith(".json"):
            os.remove(os.path.join(OUT, old))
    index, skipped = [], []
    for cc, subs in sorted(countries.items()):
        langs = localized.get(cc, [])
        table, order = {}, []

        def key(row):
            mmdd, kind, flags, names = row
            k = json.dumps(names, ensure_ascii=False, sort_keys=True)
            if k not in table:
                table[k] = len(order)
                order.append({a: b for a, b in names.items() if a != "en" or b != names["o"]})
            return (mmdd, kind, table[k], flags)

        national = {y: [key(r) for r in collect(cc, None, y, langs)] for y in YEARS}
        probe = holidays.country_holidays(cc, years=2027)
        wk = sorted(probe.weekend)
        aliases = probe.get_subdivision_aliases() if subs else {}
        out_sub = {}
        for s in subs:
            mine = {y: [key(r) for r in collect(cc, s, y, langs)] for y in YEARS}
            entry = {"n": (aliases.get(s) or [s])[0]}
            swk = sorted(holidays.country_holidays(cc, subdiv=s, years=2027).weekend)
            if swk != wk:
                entry["wk"] = swk
            for y in YEARS:
                add = [r for r in mine[y] if r not in national[y]]
                rem = [r for r in national[y] if r not in mine[y]]
                if add or rem:
                    entry[str(y)] = {k: v for k, v in (("add", add), ("del", rem)) if v}
            out_sub[s] = entry
        if not any(national.values()) and not any(len(v) > 1 for v in out_sub.values()):
            skipped.append(cc)
            continue
        data = {"wk": wk, "names": order, "y": {str(y): v for y, v in national.items()}}
        if out_sub:
            data["sub"] = out_sub
        with open(os.path.join(OUT, cc + ".json"), "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        index.append(cc)
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as f:
        json.dump({"version": holidays.__version__, "years": list(YEARS), "countries": index},
                  f, separators=(",", ":"))
    sizes = [os.path.getsize(os.path.join(OUT, c + ".json")) for c in index]
    print(f"{len(index)} countries, {sum(sizes) // 1024} KB in all, largest {max(sizes) // 1024} KB; "
          f"no holidays: {', '.join(skipped) or 'none'}")


if __name__ == "__main__":
    main()
