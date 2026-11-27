"""Parse Census 2023 tables (Pakistan Bureau of Statistics PDFs) into raw per-district counts.

Usage: python build_census.py <raw_dir> <out_dir>   -> <out_dir>/_census.json
Tables used: 1 (area, population), 2 (urban localities), 5 (age groups), 12 (literacy, schooling), 14 (employment),
18 (migration), 20/22/23/24/25 (housing). Tables 9 (religion) and 11 (mother tongue) are deliberately not read.
Every district sum is checked against the province total printed in the same table.
"""
import sys, os, re, json, glob, collections
from pdftext import pdf_lines as _pdf_lines


def pdf_lines(path):
    # Malakand is printed as "MALAKAND PROTECTED AREA"; it is a district-level unit, so treat it as one.
    return [l.replace("MALAKAND PROTECTED AREA", "MALAKAND DISTRICT") for l in _pdf_lines(path)]

RAW, OUT = sys.argv[1], sys.argv[2]
PB = RAW + "/pbs/"
PROVS = {"punjab": "Punjab", "sindh": "Sindh", "kp": "Khyber Pakhtunkhwa", "balochistan": "Balochistan", "islamabad": "Islamabad"}
NUM = re.compile(r"^-?[\d,]*\.?\d+$")


def split(line):
    """'LABEL WORDS 1,234 5.6 -' -> ('LABEL WORDS', [1234.0, 5.6, 0.0])"""
    t = line.split()
    i = len(t)
    while i > 0 and (t[i - 1] == "-" or NUM.match(t[i - 1])):
        i -= 1
    return " ".join(t[:i]), [0.0 if x == "-" else float(x.replace(",", "")) for x in t[i:]]


def find(n, p, kind):
    pat = {"prov": f"{PB}prov/table_{n}_{p}*.pdf", "dist": f"{PB}dist/table_{n}_{p}_district*.pdf"}[kind]
    c = glob.glob(pat)
    if not c and p == "punjab" and kind == "prov":
        c = glob.glob(f"{PB}prov/table_{n}_punajb*.pdf")
    return c[0] if c else None


SUB = ("TALUKA", "TEHSIL", "SUB-DIVISION", "SUB DIVISION", "DIVISION", "TOWN", "AREA", "REGION", "CANTONMENT", "SUB-TEHSIL")
D = collections.defaultdict(dict)      # (province, DISTRICT) -> raw counts
TOT = collections.defaultdict(dict)    # province -> province totals as printed


def rows(path, p, labels, province_file=False, prep=None):
    """Yield (unit, label, numbers). unit is 'X DISTRICT', '<PROVINCE>' or None (sub-district blocks)."""
    labels = sorted(labels, key=len, reverse=True)
    unit = "@PROV" if province_file or p == "islamabad" else None
    locked = province_file or p == "islamabad"
    for line in pdf_lines(path):
        if prep:
            line = prep(line)
        lab, v = split(line)
        if not v:
            if not locked and not any(ch.isdigit() for ch in line):
                u = line.upper().strip()
                if u.endswith(" DISTRICT"):
                    unit = u
                elif u in ("PUNJAB", "SINDH", "BALOCHISTAN", "KHYBER PAKHTUNKHWA"):
                    unit = "@PROV"
                elif u.endswith(SUB):
                    unit = None
            continue
        for L in labels:
            if lab.lower() == L.lower():
                yield unit, L, v
                break


def put(p, unit, key, val):
    if unit is None:
        return
    if unit == "@PROV":
        TOT[PROVS[p]].setdefault(key, val)
        if p == "islamabad":
            D[("Islamabad", "ISLAMABAD")].setdefault(key, val)
    else:
        D[(PROVS[p], unit[:-9].strip())].setdefault(key, val)


T12 = {"Population >=5": "pop5", "Population >=10": "pop10", "Literate >=10": "literate", "Never to School (all)": "never",
       "Out of School Children (5-16)": "oosc"}
T14 = {"Population": "pop10e", "Employed": "emp", "Paid Employee": "empPaid", "Own Account (Agri)": "agriOwn",
       "Unpaid F.Helper (agri)": "agriFam", "Own Account (Non-A)": "ownNonAg", "Employer": "employer",
       "Unpaid F.Helper (Non-A)": "famNonAg", "Unemployed": "unemp"}
# Table 5 age-group labels end in digits, which the generic splitter would read as numbers; rename them first.
AGE = [("UNDER 15 ", "AGEU15 "), ("15 -- 64 ", "AGE1564 "), ("65 & ABOVE ", "AGE65 "), ("ALL AGES ", "AGEALL ")]
T5 = {"AGEALL": "ageAll", "AGEU15": "ageU15", "AGE1564": "age1564", "AGE65": "age65"}


def age_prep(line):
    for a, b in AGE:
        if line.startswith(a):
            return b + line[len(a):]
    return line
T18 = {"Population": "popMig", "Migration": "mig", "Inter Provincial Migration": "migInter", "Migration from Abroad": "migAbroad"}
HOUSING = {20: ["hh", "pakka", "semiPakka", "kacha"],
           22: ["hh22", "elec", "solar", "lightOther", "gas", "lpg", "wood", "cookOther", "kitchen", "noKitchen"],
           23: ["hh23", "waterImproved", "waterInside", "waterOutside", "tap", "pump", "dugWell", "filtration", "bottled", "waterOther"],
           24: ["hh24", "sepToilet", "flush", "nonFlush", "noToilet", "sepWash", "noWash"],
           25: ["hh25", "owned", "rented", "rentFree", "govtHouse", "nonGovtHouse", "otherTenure", "ownerM", "ownerF", "room1", "room2", "room3", "room4"]}

CITIES = []
for p in PROVS:
    # ---- Table 1 (province file lists every district)
    seen_prov = False
    for line in pdf_lines(find(1, p, "prov")):
        lab, v = split(line)
        if len(v) == 10 and lab.endswith(" DISTRICT"):
            v = v[:7] + [0.0] + v[7:]          # urban share left blank (South Waziristan): no urban population
        if len(v) < 11 or lab in ("RURAL", "URBAN") or not lab or lab.endswith("DIVISION"):
            continue
        rec = dict(area=v[0], pop=v[1], male=v[2], female=v[3], density=v[6], urbanPct=v[7], hhSize=v[8], pop2017=v[9], growth=v[10])
        if lab.endswith(" DISTRICT"):
            D[(PROVS[p], lab[:-9].strip())].update(rec)
        elif not seen_prov:
            seen_prov = True
            TOT[PROVS[p]].update(rec)
            if p == "islamabad":
                D[("Islamabad", "ISLAMABAD")].update(rec)

    for kind in (("prov", "dist") if p != "islamabad" else ("prov",)):
        pf = kind == "prov" and p != "islamabad"
        f = find(12, p, kind)
        for unit, L, v in rows(f, p, T12, pf):
            if len(v) >= 12:
                k = T12[L]
                put(p, unit, k, v[0]); put(p, unit, k + "M", v[1]); put(p, unit, k + "F", v[2])
                put(p, unit, k + "Rural", v[4]); put(p, unit, k + "Urban", v[8])
        for unit, L, v in rows(find(14, p, kind), p, T14, pf):
            if len(v) >= 12:
                k = T14[L]
                put(p, unit, k, v[0]); put(p, unit, k + "M", v[1]); put(p, unit, k + "F", v[2]); put(p, unit, k + "Urban", v[8])
        f5 = find(5, p, kind)
        if not f5:
            print("  missing file: table 5", p, kind)
        else:
            for unit, L, v in rows(f5, p, T5, pf, age_prep):
                if len(v) >= 12:
                    put(p, unit, T5[L], v[0]); put(p, unit, T5[L] + "Urban", v[8])
        for unit, L, v in rows(find(18, p, kind), p, T18, pf):
            if len(v) >= 12:
                put(p, unit, T18[L], v[0])
        for n, keys in HOUSING.items():
            f = find(n, p, kind)
            if not f:
                print("  missing file: table", n, p, kind); continue
            for unit, L, v in rows(f, p, ["ALL LOCALITIES"], pf):
                if len(v) == len(keys):
                    for k, val in zip(keys, v):
                        put(p, unit, k, val)

    # ---- Table 2: urban localities
    names = sorted({k[1] for k in D if k[0] == PROVS[p]}, key=len, reverse=True)
    last = None
    for line in pdf_lines(find(2, p, "prov")):
        if line.startswith("(Part of") and last:
            last["part"] = line.strip("() ")
            continue
        lab, v = split(line)
        last = None
        if len(v) != 7 or v[0] < 1000:
            continue
        for dn in names:
            if lab.endswith(" " + dn + " DISTRICT") or (p == "islamabad" and "ISLAMABAD" in lab):
                loc = lab[: -len(dn) - 10].strip() if lab.endswith(" DISTRICT") else lab
                last = dict(prov=PROVS[p], district=dn, locality=loc, pop=v[0], pop2017=v[4], growth=v[5], hhSize=v[6])
                CITIES.append(last)
                break

# ---------------------------------------------------------------- validation
print("districts parsed:", len(D), dict(collections.Counter(k[0] for k in D)))
bad = 0
for prov in PROVS.values():
    ds = [v for k, v in D.items() if k[0] == prov]
    for key in ("pop", "area", "pop10", "literate", "never", "oosc", "emp", "empF", "mig", "hh", "pakka", "elec", "solar", "gas",
                "waterInside", "flush", "owned", "rented", "ageAll", "ageU15", "age1564", "age65", "ownNonAg", "employer", "famNonAg", "unemp"):
        s = sum(d.get(key, 0) for d in ds); miss = [k[1] for k, d in D.items() if k[0] == prov and key not in d]
        tot = TOT[prov].get(key)
        ok = tot is not None and abs(s - tot) <= max(2, 0.0005 * tot) and not miss
        if not ok:
            bad += 1
            print(f"  CHECK {prov:19s} {key:12s} districts={s:>14,.0f} province={'n/a' if tot is None else format(tot, ',.0f'):>14} missing={miss[:6]}")
print("validation:", "ALL DISTRICT SUMS MATCH PROVINCE TOTALS" if not bad else f"{bad} mismatches")
print("urban localities:", len(CITIES), "sum", f"{sum(c['pop'] for c in CITIES):,.0f}", "(national urban 93,884,702)")

json.dump(dict(districts=[dict(prov=k[0], name=k[1], **v) for k, v in sorted(D.items())], provinces=TOT, localities=CITIES),
          open(OUT + "/_census.json", "w"), indent=0)
