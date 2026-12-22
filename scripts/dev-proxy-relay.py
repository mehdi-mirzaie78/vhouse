"""Expose an existing loopback CONNECT proxy to the private Docker gateway only.

Usage: python3 scripts/dev-proxy-relay.py --listen 172.23.0.1
Stop this process when local development stops. Never bind it to a public address.
"""
import argparse
import ipaddress
import re
import select
import socket
import socketserver

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--listen", required=True)
parser.add_argument("--port", type=int, default=12335)
parser.add_argument("--upstream-port", type=int, default=12334)
args = parser.parse_args()
address = ipaddress.ip_address(args.listen)
if not address.is_private or address.is_unspecified or address.is_loopback:
    parser.error("--listen must be a private Docker gateway address")
allowed = {f"{host}:443" for host in (
    "backboard.railway.com", "api.github.com", "github.com",
    "api.cloudflare.com", "dash.cloudflare.com",
)}


class Relay(socketserver.BaseRequestHandler):
    def handle(self):
        self.request.settimeout(10)
        header = bytearray()
        while b"\r\n\r\n" not in header and len(header) < 16384:
            chunk = self.request.recv(4096)
            if not chunk:
                return
            header.extend(chunk)
        parts = bytes(header).split(b"\r\n", 1)[0].decode("ascii", errors="replace").split()
        if len(parts) != 3 or parts[0] != "CONNECT" or (parts[1] not in allowed and not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,62}\.[a-z0-9][a-z0-9-]{0,62}\.workers\.dev:443", parts[1])):
            self.request.sendall(b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n")
            return
        with socket.create_connection(("127.0.0.1", args.upstream_port), timeout=10) as upstream:
            upstream.sendall(header)
            peers = [self.request, upstream]
            while True:
                ready, _, _ = select.select(peers, [], [], 60)
                if not ready:
                    return
                for source in ready:
                    data = source.recv(65536)
                    if not data:
                        return
                    (upstream if source is self.request else self.request).sendall(data)


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


with Server((args.listen, args.port), Relay) as server:
    print("Development CONNECT relay ready on private Docker gateway", flush=True)
    server.serve_forever()
