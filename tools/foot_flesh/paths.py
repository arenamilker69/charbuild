import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
WORK = os.environ.get('FOOT_WORK', os.path.join(HERE, 'work'))
ARCHIVES = os.path.join(WORK, 'statues')
SCANS = os.path.join(WORK, 'scans')
CACHE = os.path.join(WORK, 'cache')
REF = os.path.join(WORK, 'ref')
OUT = os.path.join(WORK, 'out')
for folder in (WORK, SCANS, CACHE, REF, OUT):
    os.makedirs(folder, exist_ok=True)

def bones(sex):
    return os.path.join(WORK, f'bones_{sex}.json')

def skin(sex):
    return os.path.join(WORK, f'skin_{sex}.npz')
