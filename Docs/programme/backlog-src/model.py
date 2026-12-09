TASKS = {}
ORDER = []
FIELDS = ['pri', 'stage', 'lane', 'outcome', 'problem', 'behaviour', 'approach', 'files', 'new', 'assets', 'deps', 'decisions',
          'accept', 'tests', 'visual', 'device', 'perf', 'saves', 'security', 'flag', 'done', 'supersedes']

def T(id, **kw):
    assert id not in TASKS, 'duplicate ' + id
    d = {k: kw.get(k, '') for k in FIELDS}
    for k in kw:
        assert k in FIELDS, (id, k)
    d['deps'] = kw.get('deps', [])
    d['decisions'] = kw.get('decisions', [])
    d['files'] = kw.get('files', [])
    d['new'] = kw.get('new', [])
    TASKS[id] = d
    ORDER.append(id)
