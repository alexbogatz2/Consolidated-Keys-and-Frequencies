# Copies the Harmony Lens page into the app and puts the program's name on it.
import sys, pathlib
src = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')
NAME = 'Consolidated Keys &amp; Frequencies'
for old, new in [
    ('<title>Harmony Lens</title>', '<title>' + NAME + '</title>'),
    ("spSay('Linked. Harmony Lens will show", "spSay('Linked. Consolidated Keys & Frequencies will show"),
    ('where Harmony Lens plays the tab', 'where the app plays the tab'),
    ('<b>Open as an app</b> gives the steps for a desktop shortcut that runs Harmony Lens in its own window. ', ''),
]:
    assert src.count(old) == 1, old
    src = src.replace(old, new)
pathlib.Path('app/index.html').write_text(src, encoding='utf-8')
print('app/index.html', len(src))
