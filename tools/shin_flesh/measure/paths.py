import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
WORK = os.environ.get('SHIN_WORK') or os.path.join(HERE, 'work')
ARCHIVES = os.path.join(WORK, 'statues')
SCANS = os.path.join(WORK, 'scans')
CACHE = os.path.join(WORK, 'npz')
OUT = os.path.join(WORK, 'out')
TABLE = os.path.join(os.path.dirname(HERE), 'outline.json')
LEGS = os.path.join(HERE, 'legs.json')

def plan():
    return json.load(open(LEGS))

def used(plan):
    return [key for groups in plan['sets'].values() for group in groups for key in group]

def work(name):
    os.makedirs(WORK, exist_ok=True)
    return os.path.join(WORK, name)

def out(name):
    os.makedirs(OUT, exist_ok=True)
    return os.path.join(OUT, name)
