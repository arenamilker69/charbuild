#!/usr/bin/env python3
import http.server
import json
import os
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
ALLOWED_PREFIXES = ('standard_blue_male.', 'standard_blue_female.')
ALLOWED_EXTS = ('.obj', '.json')

class SkeletonHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def _send_json(self, status, payload):
        body = json.dumps(payload).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split('?', 1)[0]
        if path == '/api/skeleton-files':
            self._send_json(200, {'writable': True})
            return
        if path == '/':
            self.path = '/skeleton_fit.html'
        super().do_GET()

    def do_POST(self):
        if self.path.split('?', 1)[0] != '/api/skeleton-files':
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
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    host = sys.argv[2] if len(sys.argv) > 2 else '0.0.0.0'
    server = http.server.ThreadingHTTPServer((host, port), SkeletonHandler)
    print(f'Serving Skeleton Studio at http://{host}:{port}/skeleton_fit.html', flush=True)
    server.serve_forever()

if __name__ == '__main__':
    main()
