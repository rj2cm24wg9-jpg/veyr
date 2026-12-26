#!/usr/bin/env bash
# unshare -n own_net.sh <command...>: runs it in a network of its own that has nothing but 127.0.0.1, so that a test may
# take that network away (iptables -I OUTPUT -p udp -j DROP: every send fails, as when the cable is out).
python3 - <<'P'
import fcntl, socket, struct
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
fcntl.ioctl(s, 0x8914, struct.pack("16sH14s", b"lo", 0x41, b"\0" * 14))
P
exec "$@"
