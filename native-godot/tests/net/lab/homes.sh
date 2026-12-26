#!/usr/bin/env bash
# Two homes on one Linux machine, each behind its own router, so that two copies of a UDP game can be played "over the
# internet" without a packet leaving the machine. Needs root, iproute2, nft and python3; miniupnpd for upnp=yes.
#
#   home a: console 192.168.1.20 -- 192.168.1.1 router 11.0.0.2 --+-- internet, with STUN on 198.51.100.1 and 198.51.100.2
#   home b: console 192.168.1.20 -- 192.168.1.1 router 22.0.0.2 --+
#
# Both homes use the same addresses, as real ones do: whoever tries a friend's 192.168.1.20 finds himself. 11.x and 22.x are
# made up and never leave: miniupnpd and miniupnpc refuse a router whose outside address is private or a documentation range.
#
#   homes.sh up [OPTION...]              builds the homes; a lab of ours that is still up is taken down first
#     kind=cone|symmetric                cone: the same outside port for every server, the console's own while it is free, and
#                                        only whom the console has written to may answer (Linux's masquerade as it comes).
#                                        symmetric: another outside port for every server
#     upnp=yes                           the router answers UPnP (miniupnpd) and opens ports when asked
#     forward=PORT                       a port forward made by hand, UDP and TCP, to the (first) console
#     cgnat=yes                          the router has no address of its own on the internet: it stands behind its provider's (a
#                                        cone too), as 100.64.0.2. What UPnP or a forward opens there leads nowhere
#     consoles=2                         a second console, 192.168.1.21, in that home: a2 or b2
#     input=drop|reject|accept           what the router itself does with a stranger's packet: nothing; says "unreachable";
#                                        takes it in and says "unreachable". accept is the badly set up router that spoils punching
#     loss=PERCENT delay=MS jitter=MS    on the way between any two addresses, each way
#     names=NAME[,NAME...]               these host names are the lab's STUN servers, the first 198.51.100.1, the next 198.51.100.2 ...
#     "a:" or "b:" before any of the first six means that home only: a:upnp=yes b:kind=symmetric
#   homes.sh run a|b|a2|b2 COMMAND...    runs a command on a console, with a user folder (XDG_DATA_HOME) of its own
#   homes.sh router a|b COMMAND...       ... on a router: nft list ruleset, tcpdump -ni wan
#   homes.sh internet COMMAND...         ... between them: tcpdump -ni toa
#   homes.sh stun a|b|a2|b2 [PORT]       how that UDP port of the console (28765) looks from outside, to four servers
#   homes.sh show                        the routers' tables: who may come in now, and where to
#   homes.sh down                        takes down what up built, and nothing else
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STATE="$(realpath -m "${HOMES_STATE:-$HERE/run}")" # logs, the helper script and a user folder for every console
NAME="${HOMES_NAME:-vh}" # what the lab's network namespaces begin with: two labs at once need two names, and two STATEs
STUN=(198.51.100.1 198.51.100.2)
STUN_PORTS=(3478 3479 19302)
declare -A OUT=([a]=11.0.0 [b]=22.0.0)

die() { echo "homes.sh: $*" >&2; exit 1; }
in_ns() { local n=$1; shift; ip netns exec "${NAME}_$n" "$@"; }

# ------------------------------------------------------------------ the parts of the internet

write_helper() {
	cat > "$STATE/net.py" <<'PY'
"""The lab's internet: STUN servers, a slow line, the question "how do I look from outside?", and a readable NAT table."""
import errno, fcntl, heapq, itertools, os, random, re, select, socket, struct, sys, time

COOKIE = 0x2112A442


def attribute(kind, value):
    return struct.pack("!HH", kind, len(value)) + value + bytes(-len(value) % 4)


def binding_response(request, who):
    """RFC 5389. SOFTWARE stands before XOR-MAPPED-ADDRESS and is not a multiple of four long, which the RFC allows: a reader
    that cannot step over what it does not know fails here and not in somebody's home."""
    seen = struct.pack("!BBHI", 0, 1, who[1] ^ COOKIE >> 16, int.from_bytes(socket.inet_aton(who[0]), "big") ^ COOKIE)
    body = attribute(0x8022, b"lab 1") + attribute(0x0020, seen)
    return struct.pack("!HHI", 0x0101, len(body), COOKIE) + request[8:20] + body


def serve(hold, *where):
    """STUN servers on every address:port of `where`; each answers from where it was asked, `hold` ms later."""
    socks = []
    for w in where:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.bind((w.split(":")[0], int(w.split(":")[1])))
        socks.append(s)
    due = []
    while True:
        for s in select.select(socks, [], [], max(0, due[0][0] - time.monotonic()) if due else None)[0]:
            asked, who = s.recvfrom(2048)
            if len(asked) >= 20 and asked[:2] == b"\0\1" and asked[4:8] == COOKIE.to_bytes(4, "big"):
                due.append((time.monotonic() + float(hold) / 1000, s, binding_response(asked, who), who))
        while due and due[0][0] <= time.monotonic():
            _, s, reply, who = due.pop(0)
            s.sendto(reply, who)


def mapped(reply, ident):
    """(address, port) out of a binding response to the request `ident`, or None."""
    if len(reply) < 20 or reply[:2] != b"\1\1" or reply[8:20] != ident:
        return None
    at = 20
    while at + 12 <= len(reply):
        kind, size = struct.unpack_from("!HH", reply, at)
        if kind == 0x0020:
            port, ip = struct.unpack_from("!HI", reply, at + 6)
            return socket.inet_ntoa((ip ^ COOKIE).to_bytes(4, "big")), port ^ COOKIE >> 16
        at += 4 + size + -size % 4
    return None


def ask(sock, server, patience=1.0):
    """How the socket looks to one STUN server, or None. Three tries."""
    for _ in range(3):
        ident = os.urandom(12)
        sock.sendto(struct.pack("!HHI", 1, 0, COOKIE) + ident, server)
        end = time.monotonic() + patience
        while (left := end - time.monotonic()) > 0 and select.select([sock], [], [], left)[0]:
            reply, who = sock.recvfrom(2048)
            if who == server and (seen := mapped(reply, ident)):
                return seen
    return None


def stun(port, *servers):
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        sock.bind(("0.0.0.0", int(port)))
    except OSError as e:
        if e.errno != errno.EADDRINUSE:
            raise
        sys.exit(f"UDP port {port} is in use on this console; homes.sh show tells how the router maps it")
    seen = []
    for server in servers:
        host, server_port = server.split(":")
        seen.append(ask(sock, (host, int(server_port))))
        print(f"{server:>18} sees UDP port {port} as {'%s:%d' % seen[-1] if seen[-1] else 'nothing: no answer'}")
    if None not in seen:
        print("one address for everybody: a friend can be told it" if len(set(seen)) == 1
              else "another port for every server: no use telling a friend")


def slow(dev, delay, jitter):
    """A line that takes its time: what is routed into the TUN device `dev` comes out of it `delay` ms (and up to `jitter` more)
    later, in the order it went in."""
    tun = os.open("/dev/net/tun", os.O_RDWR | os.O_NONBLOCK)
    fcntl.ioctl(tun, 0x400454CA, struct.pack("16sH22x", dev.encode(), 0x0001 | 0x1000))  # TUNSETIFF, IFF_TUN | IFF_NO_PI
    line, count, last = [], itertools.count(), {}
    while True:
        if select.select([tun], [], [], max(0, line[0][0] - time.monotonic()) if line else None)[0]:
            try:
                while True:
                    packet = os.read(tun, 65535)
                    to = packet[16:20]
                    last[to] = max(last.get(to, 0), time.monotonic() + (float(delay) + random.random() * float(jitter)) / 1000)
                    heapq.heappush(line, (last[to], next(count), packet))
            except BlockingIOError:
                pass
        while line and line[0][0] <= time.monotonic():
            os.write(tun, heapq.heappop(line)[2])


def nat():
    """The router's table in words, from /proc/net/nf_conntrack of its namespace."""
    lines = []
    for entry in open("/proc/net/nf_conntrack"):
        ends = re.findall(r"src=(\S+) dst=(\S+) sport=(\d+) dport=(\d+)", entry)
        words = entry.split()
        if words[2] != "udp" or len(ends) != 2 or words[4] == "0":
            continue
        (src, dst, sport, dport), (rsrc, rdst, rsport, rdport) = ends
        silent = ", nothing has come back yet" if "[UNREPLIED]" in entry else ""
        if src.startswith(("192.168.", "100.64.")):
            if not dst.startswith(("192.168.", "239.")):
                lines.append(f"{src}:{sport} -> {dst}:{dport} leaves as {rdst}:{rdport} ({words[4]} s left{silent})")
        elif rsrc.startswith("192.168."):
            lines.append(f"{src}:{sport} -> {dst}:{dport} is let in to {rsrc}:{rsport} ({words[4]} s left{silent})")
        else:
            lines.append(f"{src}:{sport} -> {dst}:{dport} ends at the router itself ({words[4]} s left{silent})")
    print("\n".join("    " + line for line in sorted(lines)) or "    no UDP passes it")


if __name__ == "__main__":
    {"serve": serve, "stun": stun, "slow": slow, "nat": nat}[sys.argv[1]](*sys.argv[2:])
PY
}

# ------------------------------------------------------------------ building

namespace() {
	ip netns add "${NAME}_$1"
	# with its inode: a namespace of this name that somebody else made later is not ours to remove
	echo "${NAME}_$1 $(stat -Lc %i "/run/netns/${NAME}_$1")" >> "$STATE/made"
	ip -n "${NAME}_$1" link set lo up
}

# net/ settings of a namespace: "ipv4/ip_forward 1". IPv6 and bridge filters are not in every kernel, and then need no setting.
setting() { in_ns "$1" sh -c '[ ! -e "/proc/sys/net/${0%%/*}" ] || echo "$1" > "/proc/sys/net/$0"' "$2" "$3"; }

# a process that lives as long as the lab
stays() {
	local n=$1 log=$2
	shift 2
	ip netns exec "${NAME}_$n" "$@" < /dev/null > "$STATE/$log.log" 2>&1 9>&- &
	disown
}

internet() {
	namespace net
	setting net ipv6/conf/default/disable_ipv6 1
	setting net ipv4/ip_forward 1
	setting net ipv4/conf/all/rp_filter 0
	setting net ipv4/conf/default/rp_filter 0
	local s p where=() lost
	for s in "${STUN[@]}"; do
		ip -n "${NAME}_net" addr add "$s/32" dev lo
		for p in "${STUN_PORTS[@]}"; do where+=("$s:$p"); done
	done
	lost=$(awk "BEGIN { printf \"%d\", ${opt[loss]} * 100 + 0.5 }")
	in_ns net nft -f - <<-NFT
		table inet internet {
			set private { type ipv4_addr; flags interval; elements = { 10.0.0.0/8, 100.64.0.0/10, 172.16.0.0/12, 192.168.0.0/16 } }
			chain arrives {
				type filter hook prerouting priority filter; policy accept;
				iifname { "toa", "tob" } ip saddr @private counter drop comment "a home address got out"
				iifname { "toa", "tob" } ip daddr @private counter drop comment "a home address was asked for"
				$( ((lost)) && echo "iifname { \"toa\", \"tob\" } numgen random mod 10000 < $lost counter drop comment \"lost on the way\"")
			}
			chain answers {
				type filter hook output priority filter; policy accept;
				$( ((lost)) && echo "oifname { \"toa\", \"tob\" } numgen random mod 10000 < $lost counter drop comment \"answers of STUN lost\"")
			}
		}
	NFT
	# there and back again, as the slow line would take them
	stays net stun python3 -u "$STATE/net.py" serve "$(awk "BEGIN { print 2 * ${opt[delay]} + ${opt[jitter]} }")" "${where[@]}"
	if awk "BEGIN { exit !(${opt[delay]} + ${opt[jitter]} > 0) }"; then
		ip -n "${NAME}_net" tuntap add dev slow mode tun
		ip -n "${NAME}_net" link set slow up
		ip -n "${NAME}_net" route add default dev slow table 100
		# only what comes from a home takes the slow line; what comes out of it goes by the main table
		ip -n "${NAME}_net" rule add iif toa lookup 100
		ip -n "${NAME}_net" rule add iif tob lookup 100
		stays net slow python3 -u "$STATE/net.py" slow slow "${opt[delay]}" "${opt[jitter]}"
	fi
}

# a wire: NAMESPACE DEVICE ADDRESS at the near end, the same at the far end, which is the near end's way out. Both ends are made
# where they belong, so nothing ever appears among the machine's own interfaces.
wire() {
	ip link add "$2" netns "${NAME}_$1" type veth peer name "$5" netns "${NAME}_$4"
	ip -n "${NAME}_$1" addr add "$3/24" dev "$2"
	ip -n "${NAME}_$4" addr add "$6/24" dev "$5"
	ip -n "${NAME}_$4" link set "$5" up
	ip -n "${NAME}_$1" link set "$2" up
	ip -n "${NAME}_$1" route add default via "$6"
}

# the provider's own router, for a home without an address of its own
provider() {
	local h=$1
	namespace "p$h"
	setting "p$h" ipv6/conf/default/disable_ipv6 1
	setting "p$h" ipv4/ip_forward 1
	in_ns "p$h" nft -f - <<-NFT
		table inet provider {
			chain input { type filter hook input priority filter; policy drop; ct state established,related accept; icmp type echo-request accept; }
			chain forward { type filter hook forward priority filter; policy drop; ct state established,related accept; iifname "customers" accept; }
			chain postrouting { type nat hook postrouting priority srcnat; policy accept; oifname "wan" masquerade; }
		}
	NFT
}

home() {
	local h=$1 i who
	namespace "r$h"
	setting "r$h" ipv6/conf/default/disable_ipv6 1
	setting "r$h" ipv4/ip_forward 1
	if [ "${opt[$h:cgnat]}" = yes ]; then
		provider "$h"
		wire "p$h" wan "${OUT[$h]}.2" net "to$h" "${OUT[$h]}.1"
		wire "r$h" wan 100.64.0.2 "p$h" customers 100.64.0.1
	else
		wire "r$h" wan "${OUT[$h]}.2" net "to$h" "${OUT[$h]}.1"
	fi
	# consoles of one home reach each other past the router's rules, as on a real switch
	setting "r$h" bridge/bridge-nf-call-iptables 0
	ip -n "${NAME}_r$h" link add lan type bridge mcast_snooping 0
	ip -n "${NAME}_r$h" addr add 192.168.1.1/24 dev lan
	ip -n "${NAME}_r$h" link set lan up
	for ((i = 1; i <= ${opt[$h:consoles]}; i++)); do
		who=$h$( ((i > 1)) && echo "$i" || true)
		namespace "$who"
		ip link add "port$i" netns "${NAME}_r$h" type veth peer name eth0 netns "${NAME}_$who"
		ip -n "${NAME}_r$h" link set "port$i" master lan up
		ip -n "${NAME}_$who" addr add "192.168.1.$((19 + i))/24" dev eth0
		ip -n "${NAME}_$who" link set eth0 up
		ip -n "${NAME}_$who" route add default via 192.168.1.1
	done
	router "$h"
}

# The router's own rules. The chains named miniupnpd are the ones it is built to fill (see its nft_init.sh).
router() {
	local h=$1 how="" forward=${opt[$1:forward]} input=""
	[ "${opt[$h:kind]}" = symmetric ] && how="random,fully-random"
	[ "${opt[$h:input]}" != drop ] && input='iifname "wan" counter '"${opt[$h:input]}"
	in_ns "r$h" nft -f - <<-NFT
		table inet filter {
			chain input {
				type filter hook input priority filter; policy drop;
				ct state established,related accept
				iifname { "lo", "lan" } accept
				icmp type echo-request accept
				$input
				counter comment "strangers at the door, dropped"
			}
			chain forward {
				type filter hook forward priority filter; policy drop;
				ct state established,related accept
				iifname "lan" oifname "wan" accept
				jump miniupnpd
				$([ -n "$forward" ] && echo "iifname \"wan\" ip daddr 192.168.1.20 meta l4proto { tcp, udp } th dport $forward counter accept comment \"forwarded by hand\"")
			}
			chain prerouting {
				type nat hook prerouting priority dstnat; policy accept;
				jump prerouting_miniupnpd
				$([ -n "$forward" ] && echo "iifname \"wan\" meta l4proto { tcp, udp } th dport $forward dnat ip to 192.168.1.20:$forward")
			}
			chain postrouting {
				type nat hook postrouting priority srcnat; policy accept;
				jump postrouting_miniupnpd
				oifname "wan" masquerade $how
			}
			chain miniupnpd { }
			chain prerouting_miniupnpd { }
			chain postrouting_miniupnpd { }
		}
	NFT
	[ "${opt[$h:upnp]}" = yes ] || return 0
	cat > "$STATE/upnp_$h.conf" <<-CONF
		ext_ifname=wan
		listening_ip=lan
		ipv6_disable=yes
		http_port=5000
		enable_upnp=yes
		secure_mode=yes
		uuid=00000000-0000-4000-8000-00000000000$h
		upnp_table_name=filter
		upnp_nat_table_name=filter
		upnp_forward_chain=miniupnpd
		upnp_nat_chain=prerouting_miniupnpd
		upnp_nat_postrouting_chain=postrouting_miniupnpd
		allow 1024-65535 192.168.1.0/24 1024-65535
		deny 0-65535 0.0.0.0/0 0-65535
	CONF
	stays "r$h" "upnp_$h" miniupnpd -d -f "$STATE/upnp_$h.conf" -P "$STATE/upnp_$h.pid"
}

# until something listens there, or it is plain that nothing will
listening() {
	local n=$1 port=$2 log=$3 i
	for ((i = 0; i < 100; i++)); do
		in_ns "$n" ss -Hlun "sport = :$port" | grep -q . && return 0
		sleep 0.05
	done
	die "nothing listens on UDP $port in ${NAME}_$n: see $STATE/$log.log"
}

# until the slow line, if there is one, has somebody at its other end
flowing() {
	local i
	ip -n "${NAME}_net" link show slow > /dev/null 2>&1 || return 0
	for ((i = 0; i < 100; i++)); do
		ip -n "${NAME}_net" link show slow | grep -q LOWER_UP && return 0
		sleep 0.05
	done
	die "the slow line does not run: see $STATE/slow.log"
}

up() {
	declare -gA opt=([loss]=0 [delay]=0 [jitter]=0 [names]="")
	local h key value arg homes n
	for h in a b; do opt[$h:kind]=cone opt[$h:upnp]=no opt[$h:forward]="" opt[$h:cgnat]=no opt[$h:consoles]=1 opt[$h:input]=drop; done
	for arg in "$@"; do
		[[ $arg =~ ^(([ab]):)?([a-z]+)=(.*)$ ]] || die "what is \"$arg\"? Options look like kind=symmetric or a:upnp=yes"
		homes=${BASH_REMATCH[2]} key=${BASH_REMATCH[3]} value=${BASH_REMATCH[4]}
		case $key in
			loss | delay | jitter | names) [ -z "$homes" ] || die "$key is for the line between the homes, not for one of them" ;;
			*) homes=${homes:-a b} ;;
		esac
		case $key in
			kind) [[ $value =~ ^(cone|symmetric)$ ]] ;;
			upnp | cgnat) [[ $value =~ ^(yes|no)$ ]] ;;
			forward) [[ $value =~ ^([1-9][0-9]{0,4})?$ ]] && ((${value:-0} <= 65535)) ;;
			consoles) [[ $value =~ ^[12]$ ]] ;;
			input) [[ $value =~ ^(drop|reject|accept)$ ]] ;;
			loss) [[ $value =~ ^[0-9]{1,2}(\.[0-9]+)?$ ]] ;;
			delay | jitter) [[ $value =~ ^[0-9]+(\.[0-9]+)?$ ]] ;;
			names) [[ $value =~ ^[A-Za-z0-9.,-]*$ ]] ;;
			*) die "there is no option \"$key\"" ;;
		esac || die "\"$value\" will not do for $key"
		if [ -n "$homes" ]; then for h in $homes; do opt[$h:$key]=$value; done; else opt[$key]=$value; fi
	done
	[[ ${opt[a:upnp]}${opt[b:upnp]} != *yes* ]] || command -v miniupnpd > /dev/null || die "upnp=yes needs miniupnpd"

	mkdir -p "$STATE"
	exec 9> "$STATE/lock"
	flock 9
	take_down
	n=$(ip netns list | awk -v name="${NAME}_" 'index($1, name) == 1 { print $1 }' | tr '\n' ' ')
	[ -z "$n" ] || die "these are not of my making, and in the way: $n"
	BUILT=""
	trap '[ -n "$BUILT" ] || take_down' EXIT
	write_helper
	{
		echo "127.0.0.1 localhost"
		n=0
		for h in ${opt[names]//,/ }; do echo "${STUN[n++ % ${#STUN[@]}]} $h"; done
	} > "$STATE/hosts"
	# the router is asked for every other name, as in a real home; it knows none and says so at once
	printf 'nameserver 192.168.1.1\noptions timeout:1 attempts:1\n' > "$STATE/resolv.conf"
	for key in "${!opt[@]}"; do echo "$key=${opt[$key]}"; done | sort > "$STATE/options"
	internet
	home a
	home b
	listening net "${STUN_PORTS[-1]}" stun
	flowing
	for h in a b; do [ "${opt[$h:upnp]}" = no ] || listening "r$h" 1900 "upnp_$h"; done
	BUILT=yes
	describe
}

take_down() {
	[ -f "$STATE/made" ] || return 0
	local n inode pids i
	while read -r n inode; do
		[ "$(stat -Lc %i "/run/netns/$n" 2> /dev/null)" = "$inode" ] || continue
		for i in {1..20}; do
			pids=$(ip netns pids "$n") || break
			[ -n "$pids" ] || break
			# shellcheck disable=SC2086
			kill $( ((i > 10)) && echo -9) $pids 2> /dev/null || true
			sleep 0.05
		done
		ip netns del "$n"
	done < "$STATE/made"
	rm -f "$STATE/made" "$STATE/options"
}

# ------------------------------------------------------------------ using it

is_up() { [ -f "$STATE/options" ] && [ -e /run/netns/${NAME}_net ] || die "the homes are not up: homes.sh up"; }

describe() {
	local h key
	declare -A o=()
	while IFS='=' read -r key value; do o[$key]=$value; done < "$STATE/options"
	for h in a b; do
		printf 'home %s: outside %s.2, %s router%s%s%s%s%s\n' "$h" "${OUT[$h]}" "${o[$h:kind]}" \
			"$([ "${o[$h:cgnat]}" = no ] || echo " behind its provider's")" \
			"$([ "${o[$h:upnp]}" = no ] || echo ", UPnP")" \
			"$([ -z "${o[$h:forward]}" ] || echo ", port ${o[$h:forward]} forwarded by hand")" \
			"$([ "${o[$h:consoles]}" = 1 ] || echo ", two consoles")" \
			"$([ "${o[$h:input]}" = drop ] || echo ", strangers: ${o[$h:input]}")"
	done
	echo "between them: loss ${o[loss]} %, delay ${o[delay]} ms each way, jitter up to ${o[jitter]} ms; STUN on ${STUN[*]}, ports ${STUN_PORTS[*]}"
}

show() {
	is_up
	describe
	local h
	for h in a b; do
		echo "router $h"
		in_ns "r$h" python3 "$STATE/net.py" nat
		in_ns "r$h" nft list chain inet filter prerouting_miniupnpd | sed -n 's/^\t\t/    opened by UPnP: /p'
		in_ns "r$h" nft list chain inet filter input | sed -n 's/^\t\tcounter packets \([0-9]*\).*comment.*/    \1 packets of strangers dropped/p'
		if [ -e "/run/netns/${NAME}_p$h" ]; then
			echo "the provider's router before it"
			in_ns "p$h" python3 "$STATE/net.py" nat
		fi
	done
	in_ns net nft list table inet internet | sed -n 's/.*counter packets \([0-9]*\) .*comment "\(.*\)"/internet: \1 x \2/p'
}

console() {
	case ${1-} in a | b | a2 | b2) ;; *) die "which console? a, b, a2 or b2" ;; esac
	is_up
	[ -e "/run/netns/${NAME}_$1" ] || die "there is no console $1: up $1 consoles=2"
}

case ${1-} in
	up | run | router | internet | stun | show | down) [ "$(id -u)" = 0 ] || die "needs root" ;;
	*) sed -n '2,/^set /{/^set /!s/^# \{0,1\}//p}' "$0"; exit 2 ;;
esac
command=$1
shift
case $command in
	up) up "$@" ;;
	down)
		mkdir -p "$STATE"
		exec 9> "$STATE/lock"
		flock 9
		take_down
		;;
	run)
		console "${1-}"
		who=$1
		shift
		[ $# -gt 0 ] || die "run what?"
		export XDG_DATA_HOME="$STATE/disk_$who"
		mkdir -p "$XDG_DATA_HOME"
		unset http_proxy https_proxy all_proxy HTTP_PROXY HTTPS_PROXY ALL_PROXY # this machine's, not the console's
		# ip netns exec gives the command its own view of the file system, so it alone sees these two files
		exec ip netns exec "${NAME}_$who" sh -c 'mount --bind "$0/hosts" /etc/hosts && mount --bind "$0/resolv.conf" /etc/resolv.conf && exec "$@"' "$STATE" "$@"
		;;
	router)
		case ${1-} in a | b) ;; *) die "which router? a or b" ;; esac
		is_up
		h=$1
		shift
		exec ip netns exec "${NAME}_r$h" "$@"
		;;
	internet) is_up; exec ip netns exec "${NAME}_net" "$@" ;;
	stun)
		console "${1-}"
		in_ns "$1" python3 "$STATE/net.py" stun "${2:-28765}" "${STUN[0]}:${STUN_PORTS[0]}" "${STUN[0]}:${STUN_PORTS[1]}" "${STUN[1]}:${STUN_PORTS[0]}" "${STUN[1]}:${STUN_PORTS[1]}"
		;;
	show) show ;;
esac
