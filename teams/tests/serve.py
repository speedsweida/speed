# Petit serveur de test : sert le site construit avec ses en-têtes de sécurité (CSP comprise), sans code d'accès
import http.server, functools, sys, re, os
root, port, csp = sys.argv[1], int(sys.argv[2]), (sys.argv[3:] or ['1'])[0] == '1'
HD = [l.strip().split(': ', 1) for l in open(root + '/_headers').read().split('/teams/js')[0].splitlines()[1:] if ': ' in l]
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(s):
        for k, v in HD:
            if k != 'Strict-Transport-Security' and (csp or k != 'Content-Security-Policy'): s.send_header(k, v)
        super().end_headers()
    def log_message(s, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=root)).serve_forever()
