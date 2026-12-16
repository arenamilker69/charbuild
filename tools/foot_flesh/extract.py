import glob, os, sys
import py7zr
import paths

wanted = [w.lower() for w in sys.argv[1:]] or ['ares borghese', 'venus cesarini']
for archive in sorted(glob.glob(os.path.join(paths.ARCHIVES, '*.7z'))):
    name = os.path.basename(archive)[:-3]
    if not any(w in name.lower() for w in wanted) and wanted != ['all']:
        continue
    out = os.path.join(paths.SCANS, name)
    if os.path.isdir(out) and os.listdir(out):
        print('have', name)
        continue
    os.makedirs(out, exist_ok=True)
    with py7zr.SevenZipFile(archive, 'r') as z:
        z.extractall(out)
    print('extracted', name)
