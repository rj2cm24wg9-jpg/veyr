# Backlog source (V5)

`TRANSFORMATION_BACKLOG.md` is **generated** from these files. Edit the task data here, never the generated file.

| File | Contents |
| --- | --- |
| `s0.py` … `s5.py` | Task data by stage |
| `model.py` | The 18-field schema |
| `build.py` | The checks |
| `render.py` | Writes the Markdown |

## Run

From the repository root:

```
python3 Docs/programme/backlog-src/build.py
python3 Docs/programme/backlog-src/render.py
```

`build.py` exits non-zero on any failed check. It checks:

- duplicate IDs;
- missing dependencies and cycles;
- a dependency in a later stage than its task;
- empty P0/P1 fields;
- cited files that neither exist nor are created by a dependency;
- "new" files that already exist;
- active IDs that are also retired.

Devin runs both after editing any task and commits all three: the data, the generated `tasks.json` and the Markdown.
