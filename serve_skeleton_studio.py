#!/usr/bin/env python3
import http.server
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
ALLOWED_PREFIXES = ('standard_blue_male.', 'standard_blue_female.')
ALLOWED_EXTS = ('.obj', '.json')

class SkeletonHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        # Everything is served from disk on every request: no browser cache, no
        # 304s. A refresh must always produce a full reload of the current files.
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    def _send_json(self, status, payload, *_ignored):
        body = json.dumps(payload).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_head(self):
        # ignoring the conditional headers means a refresh never gets a 304 with
        # stale content; the file is always sent in full
        for header in ('If-Modified-Since', 'If-None-Match'):
            if header in self.headers:
                del self.headers[header]
        return super().send_head()

    def do_GET(self):
        path = self.path.split('?', 1)[0]
        if path == '/api/skeleton-files':
            self._send_json(200, {'writable': True})
            return
        if path == '/api/user-statues':
            self._send_json(200, self._list_user_statues())
            return
        if path == '/':
            self.path = '/skeleton_fit.html'
        super().do_GET()

    def _list_user_statues(self):
        """Scan statues/ for .obj files and return a list of statue specs.

        Each spec: {key, file, label, culture, era, gender, height_m, spawn_scale,
        source, sourceUrl}
        Optional sidecar: <name>.meta.json next to <name>.obj with any of the
        above fields. Without a sidecar we guess from the filename.
        """
        statues_dir = os.path.join(ROOT, 'statues')
        specs = []
        if not os.path.isdir(statues_dir):
            return specs
        for entry in sorted(os.listdir(statues_dir)):
            if not entry.lower().endswith('.obj'):
                continue
            name = entry[:-4]  # strip .obj
            key = 'user_' + name
            spec = {
                'key': key,
                'file': entry,
                'label': name.replace('_', ' ').title(),
                'culture': 'custom',
                'era': 'user upload',
                'gender': 'unknown',
                'description': f'User-added statue: {entry}',
                'source': 'custom / user upload',
                'sourceUrl': '',
                'height_m': 1.7,
                'spawn_scale': 1.0,
            }
            # Optional sidecar metadata: name.meta.json
            sidecar = os.path.join(statues_dir, name + '.meta.json')
            if os.path.isfile(sidecar):
                try:
                    with open(sidecar, 'r', encoding='utf-8') as f:
                        meta = json.load(f)
                    if isinstance(meta, dict):
                        for field in ('label', 'culture', 'era', 'gender',
                                      'description', 'source', 'sourceUrl',
                                      'height_m', 'spawn_scale'):
                            if field in meta and meta[field] is not None:
                                spec[field] = meta[field]
                except Exception:
                    pass  # keep defaults if sidecar is broken
            specs.append(spec)
        return specs

    def _run_fit_hex(self, data):
        verts = data.get('verts') or data.get('boneVerts')
        midline = bool(data.get('midline'))
        padding_pct = data.get('paddingPct', 0)
        point_count = data.get('pointCount')
        faces = data.get('faces')
        if not isinstance(verts, list) or len(verts) < 8:
            return 400, {'ok': False, 'error': 'Expected verts array with at least 8 points.'}
        try:
            if point_count is not None:
                point_count = max(4, int(point_count))
        except Exception:
            point_count = None
        script = os.path.join(ROOT, 'skeleton_fit_flesh_fit.js')
        payload_obj = {'verts': verts, 'faces': faces, 'midline': midline, 'paddingPct': padding_pct}
        if point_count is not None:
            payload_obj['pointCount'] = point_count
        payload = json.dumps(payload_obj)
        try:
            proc = subprocess.run(
                ['node', script, '--solve'],
                input=payload.encode('utf-8'),
                capture_output=True,
                timeout=300,
            )
        except Exception as exc:
            return 500, {'ok': False, 'error': str(exc)}
        out = proc.stdout.decode('utf-8', errors='replace').strip()
        if not out:
            err = proc.stderr.decode('utf-8', errors='replace').strip()
            return 500, {'ok': False, 'error': err or f'fit solver exited with code {proc.returncode}'}
        try:
            result = json.loads(out)
        except Exception:
            err = proc.stderr.decode('utf-8', errors='replace').strip()
            return 500, {'ok': False, 'error': err or out[:500]}
        if not result.get('ok'):
            return 500, result
        return 200, result

    def do_POST(self):
        path = self.path.split('?', 1)[0]
        if path == '/api/fit-hex':
            try:
                length = int(self.headers.get('Content-Length') or '0')
                if length <= 0 or length > 64 * 1024 * 1024:
                    self._send_json(400, {'ok': False, 'error': 'Invalid payload size.'})
                    return
                data = json.loads(self.rfile.read(length).decode('utf-8'))
                status, result = self._run_fit_hex(data)
                self._send_json(status, result)
            except Exception as exc:
                self._send_json(500, {'ok': False, 'error': str(exc)})
            return
        if path != '/api/skeleton-files':
            self._send_json(404, {'error': 'Unknown endpoint.'})
            return
        try:
            length = int(self.headers.get('Content-Length') or '0')
            if length <= 0 or length > 64 * 1024 * 1024:
                self._send_json(400, {'error': 'Invalid payload size.'})
                return
            data = json.loads(self.rfile.read(length).decode('utf-8'))
            sex = data.get('sex')
            obj_text = data.get('objText')
            json_text = data.get('jsonText')
            if sex not in ('male', 'female') or not isinstance(obj_text, str) or not isinstance(json_text, str):
                self._send_json(400, {'error': 'Expected sex, objText, and jsonText.'})
                return
            json.loads(json_text)
            if '\no ' not in obj_text or '\nv ' not in obj_text or '\nf ' not in obj_text:
                self._send_json(400, {'error': 'OBJ payload missing geometry.'})
                return
            for ext, content in (('.obj', obj_text), ('.json', json_text)):
                name = f'standard_blue_{sex}{ext}'
                if not name.startswith(ALLOWED_PREFIXES) or not name.endswith(ALLOWED_EXTS):
                    self._send_json(400, {'error': 'Disallowed filename.'})
                    return
                target = os.path.join(ROOT, name)
                tmp = target + '.tmp'
                with open(tmp, 'w', encoding='utf-8', newline='\n') as fh:
                    fh.write(content)
                os.replace(tmp, target)
            self._send_json(200, {'ok': True, 'sex': sex, 'files': [f'standard_blue_{sex}.obj', f'standard_blue_{sex}.json']})
        except Exception as exc:
            self._send_json(500, {'error': str(exc)})

def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    host = sys.argv[2] if len(sys.argv) > 2 else '127.0.0.1'
    server = http.server.ThreadingHTTPServer((host, port), SkeletonHandler)
    print(f'Serving Skeleton Studio at http://{host}:{port}/skeleton_fit.html', flush=True)
    server.serve_forever()

if __name__ == '__main__':
    main()
