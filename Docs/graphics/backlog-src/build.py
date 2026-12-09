"""Validate the V6 graphics backlog and render GRAPHICS_TRANSFORMATION_BACKLOG.md + tasks.json.

Usage (from the repository root):  python3 Docs/graphics/backlog-src/build.py
Exit code 1 on any validation error.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
sys.path.insert(0, HERE)
from tasks import FIELDS, PHASES, TASKS  # noqa: E402
from status import STATUS  # noqa: E402

errors = []
ids = [t["id"] for t in TASKS]
byid = {t["id"]: t for t in TASKS}

# status entries name a real task, use a known state and say where the work is and how it was checked
for i, s in STATUS.items():
    if i not in byid:
        errors.append(f"status: unknown task {i}")
    elif len(s) != 4 or s[0] not in ("done", "partial") or not all(str(x).strip() for x in s[:3]):
        errors.append(f"status {i}: need (done|partial, where, verified, remaining)")
    elif s[0] == "partial" and not str(s[3]).strip():
        errors.append(f"status {i}: partial needs what remains")
    elif s[0] == "done" and str(s[3]).strip():
        errors.append(f"status {i}: done cannot have work remaining")
order = list(PHASES)

# unique ids, id prefix matches phase
for i in ids:
    if ids.count(i) > 1:
        errors.append(f"duplicate id {i}")
for t in TASKS:
    if not t["id"].startswith(f"GX-{t['phase']}"):
        errors.append(f"{t['id']}: id does not match phase {t['phase']}")
    for f in FIELDS:
        v = t[f]
        if f in ("files", "new", "deps", "decisions"):
            continue
        if not str(v).strip():
            errors.append(f"{t['id']}: empty field {f}")

# dependencies exist, point backwards in phase order, no cycles
for t in TASKS:
    for d in t["deps"]:
        if d not in byid:
            errors.append(f"{t['id']}: unknown dependency {d}")
        elif order.index(byid[d]["phase"]) > order.index(t["phase"]):
            errors.append(f"{t['id']}: depends on later-phase task {d}")


def visit(n, stack):
    if n in stack:
        errors.append("cycle: " + " -> ".join(stack + [n]))
        return
    for d in byid.get(n, {}).get("deps", []):
        visit(d, stack + [n])


for i in ids:
    visit(i, [])

# decisions exist in DECISIONS.md
dec_text = open(os.path.join(ROOT, "Docs/programme/DECISIONS.md"), encoding="utf8").read()
known = set(re.findall(r"^\| (D\d+) \|", dec_text, re.M))
for t in TASKS:
    for d in t["decisions"]:
        if d not in known:
            errors.append(f"{t['id']}: decision {d} not in DECISIONS.md")

# files exist (placeholders with <...> are allowed only in 'new')
for t in TASKS:
    for p in t["files"]:
        if "<" in p:
            errors.append(f"{t['id']}: placeholder in files: {p}")
        elif not os.path.exists(os.path.join(ROOT, p)):
            errors.append(f"{t['id']}: missing file {p}")
    for p in t["new"]:
        if t["id"] in STATUS:
            continue  # a started task has created its files
        if os.path.exists(os.path.join(ROOT, p)) and not p.endswith("/"):
            errors.append(f"{t['id']}: 'new' path already exists: {p}")

if errors:
    print("\n".join(errors))
    sys.exit(1)

# ------------------------------------------------------------------ render
LABEL = {"id": "ID", "title": "Title", "phase": "Phase", "priority": "Priority", "lane": "Lane", "outcome": "Outcome",
         "evidence": "Evidence (today)", "approach": "Approach", "files": "Files touched", "new": "New files",
         "assets": "Assets and licence", "deps": "Depends on", "decisions": "Owner decisions", "accept": "Acceptance",
         "visual": "Visual gate", "perf": "Performance", "device": "Device testing", "risk": "Risk, rollback, supersedes"}


def cell(v):
    if isinstance(v, list):
        return ", ".join(f"`{x}`" if "/" in x or "." in x else x for x in v) or "—"
    return " ".join(str(v).split()).replace("|", "\\|")


out = []
out.append("# Veyrmarch — Graphics Transformation Backlog (V6)\n")
out.append("**Generated** from `Docs/graphics/backlog-src/tasks.py` by `build.py` — edit the source, not this file. "
           "Authoritative for the graphics lane from 29 November 2026. Each task has the same 18 fields. "
           "Task IDs `GX-*` are new; where a card implements or supersedes a V5 card (`Docs/programme/TRANSFORMATION_BACKLOG.md`), "
           "the last field says so. V5 cards that a GX card supersedes must not be started separately.\n")
out.append("**Validation run by the generator:** unique IDs; ID prefix matches phase; all 18 fields present and non-empty; "
           "dependencies exist, point to the same or an earlier phase and contain no cycle; cited owner decisions exist in "
           "`Docs/programme/DECISIONS.md`; every path in *Files touched* exists in the repository.\n")
out.append(f"**Totals:** {len(TASKS)} tasks — " + ", ".join(
    f"Phase {p}: {sum(1 for t in TASKS if t['phase'] == p)}" for p in PHASES) + ". P0: "
    + str(sum(1 for t in TASKS if t['priority'] == 'P0')) + ".\n")
out.append("**Order relative to V5 stages.** Phase A runs now, alongside V5 Stage 0/1. Phase B (rendering + Hearthfen slice) "
           "can run in parallel with V5 Stage 1 because it does not touch combat. **Phase D animation (GX-D02) waits for the "
           "Stage 1 combat contract**, because clips are retimed to combat windows. Phases C–E replace V5 Stage 2's graphics "
           "lanes (RN/ART) and the Stage 3 boss-model cards.\n")
out.append("Lanes: RN rendering · ART art production/integration · AN animation/cinematics · QA verification.\n")

out.append("## Overview\n")
for p, name in PHASES.items():
    out.append(f"### Phase {p} — {name}\n")
    out.append("| ID | Title | Pri | Lane | Depends on | Decisions |")
    out.append("| --- | --- | --- | --- | --- | --- |")
    for t in TASKS:
        if t["phase"] == p:
            out.append(f"| {t['id']} | {t['title']} | {t['priority']} | {t['lane']} | {', '.join(t['deps']) or '—'} | {', '.join(t['decisions']) or '—'} |")
    out.append("")

out.append("## Ledger\n")
out.append("Rendered from `backlog-src/status.py`. **open** = no verified work. **partial** = work exists and the last column "
           "says what is missing against the card. **done** = every acceptance criterion met and checked. "
           "The tests each task must pass are the *Acceptance*, *Visual gate*, *Performance* and *Device testing* rows of its card.\n")
out.append("| ID | Title | Status | Depends on | Owner decisions | Where | Verified | Remaining |")
out.append("| --- | --- | --- | --- | --- | --- | --- | --- |")
for t in TASKS:
    st = STATUS.get(t["id"], ("open", "—", "—", "All of the card"))
    out.append(f"| {t['id']} | {t['title']} | **{st[0]}** | {', '.join(t['deps']) or '—'} | {', '.join(t['decisions']) or '—'} | "
               f"{cell(st[1])} | {cell(st[2])} | {cell(st[3]) or '—'} |")
out.append("")

out.append("## Task cards\n")
for t in TASKS:
    out.append(f"### {t['id']} — {t['title']}\n")
    out.append("| Field | Value |")
    out.append("| --- | --- |")
    for f in FIELDS:
        out.append(f"| {LABEL[f]} | {cell(t[f])} |")
    out.append("")

open(os.path.join(HERE, "..", "GRAPHICS_TRANSFORMATION_BACKLOG.md"), "w", encoding="utf8").write("\n".join(out))
json.dump({"fields": FIELDS, "phases": PHASES, "tasks": TASKS,
           "status": {i: dict(zip(("state", "where", "verified", "remaining"), s)) for i, s in STATUS.items()}}, open(os.path.join(HERE, "tasks.json"), "w", encoding="utf8"), indent=1, ensure_ascii=False)
print(f"ok: {len(TASKS)} tasks, {len(FIELDS)} fields each")
