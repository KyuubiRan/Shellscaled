// Copyright (c) 2026 KyuubiRan
// SPDX-License-Identifier: BSD-3-Clause

package main

import (
	"context"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"net/http"
	"net/netip"
	"strings"
	"testing"
	"time"
)

func TestMagicDNSCheckRPC(t *testing.T) {
	for _, extra := range []string{"", `,"locale":"zh-TW"`, `,"name":"example.test"`, `,"command":""`, `,"path":null`, `,"magicDNSEnabled":true`, `,"settings":null`, `,"url":"https://example.test/"`} {
		raw := `{"action":"magicdns-check"` + extra + `}`
		_, err := decodeRequest(base64.StdEncoding.EncodeToString([]byte(raw)))
		if (err == nil) != (extra == "" || strings.HasPrefix(extra, `,"locale":`)) {
			t.Fatalf("unexpected field validation for %s", extra)
		}
	}
}

func TestMagicDNSCheck(t *testing.T) {
	for _, tc := range []struct{ name, want string }{
		{"dual", "passed"}, {"ipv6-only", "passed"}, {"disabled", "inactive"}, {"pending", "inactive"},
		{"stale", "inactive"}, {"failed", "inactive"}, {"stopped", "inactive"}, {"changed", "inactive"},
		{"foreign-suffix", "unavailable"}, {"no-address", "unavailable"}, {"malformed", "internal"},
		{"wrong-name", "internal"}, {"wrong-address", "internal"}, {"refused", "internal"},
		{"no-system", "system"}, {"mixed", "mismatch"}, {"timeout", "timeout"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			const host = "phone.team.ts.net"
			addr := netip.MustParseAddr("100.64.0.20")
			name, state := host+".", "Running"
			ips := []string{"fd7a:115c:a1e0::20", addr.String()}
			network, record, qtype := "ip4", "A", uint16(1)
			switch tc.name {
			case "ipv6-only":
				addr = netip.MustParseAddr(ips[0])
				ips, network, record, qtype = ips[:1], "ip6", "AAAA", 28
			case "foreign-suffix":
				name = "phone.badteam.ts.net."
			case "no-address":
				ips = nil
			case "stopped":
				state = "Stopped"
			}
			p, _ := dnsTestProxy(t, func(r *http.Request) (int, string) {
				if r.Method != "GET" {
					t.Fatal("unexpected write")
				}
				switch r.URL.Path {
				case "/localapi/v0/status":
					if r.URL.RawQuery != "peers=false" {
						t.Fatal("unexpected peer request")
					}
					body, _ := json.Marshal(map[string]any{
						"BackendState": state, "TailscaleIPs": ips, "Self": map[string]string{"DNSName": name},
						"CurrentTailnet": map[string]string{"MagicDNSSuffix": "Team.ts.net."},
					})
					return 200, string(body)
				case "/localapi/v0/dns-query":
					if r.URL.Query().Get("name") != host+"." || r.URL.Query().Get("type") != record || tc.want == "unavailable" {
						t.Fatal("unexpected internal query")
					}
					answerName, answerIP := host, addr
					if tc.name == "wrong-name" {
						answerName = "other.team.ts.net"
					}
					if tc.name == "wrong-address" {
						answerIP = addr.Next()
					}
					packet := testQuery(1, answerName, qtype)
					packet[2], packet[7] = 0x81, 1
					packet = append(packet, 0xc0, 12)
					packet = binary.BigEndian.AppendUint16(packet, qtype)
					packet = append(packet, 0, 1, 0, 0, 0, 60, 0, byte(len(answerIP.AsSlice())))
					packet = append(packet, answerIP.AsSlice()...)
					if tc.name == "malformed" {
						packet = packet[:len(packet)-1]
					}
					if tc.name == "refused" {
						packet[3] = 5
					}
					body, _ := json.Marshal(map[string][]byte{"Bytes": packet})
					return 200, string(body)
				default:
					t.Fatalf("unexpected API %s", r.URL.Path)
					return 500, ""
				}
			})
			old := magicDNSStatePath
			magicDNSStatePath = p.state
			t.Cleanup(func() { magicDNSStatePath = old })
			ctx, cancel := context.WithCancel(context.Background())
			defer cancel()
			request, _ := readMagicDNSRequest()
			p.enabled, p.generation, p.daemon, p.mode = true, request.Generation, "Running", "tailnet"
			p.rulesOK[0] = true
			now := time.Now()
			switch tc.name {
			case "stale":
				now = now.Add(-time.Minute)
			case "disabled", "pending":
				if err := requestMagicDNS(ctx, tc.name == "pending"); err != nil {
					t.Fatal(err)
				}
			case "failed":
				p.applyFailed = true
			}
			p.writeState(now)
			calls := 0
			got := p.backend.checkMagicDNS(ctx, func(ctx context.Context, net, query string) ([]netip.Addr, error) {
				calls++
				if _, bounded := ctx.Deadline(); !bounded || net != network || query != host+"." {
					t.Fatal("unexpected system lookup")
				}
				switch tc.name {
				case "no-system":
					return nil, errors.New("sensitive diagnostic")
				case "mixed":
					return []netip.Addr{addr, addr.Next()}, nil
				case "timeout":
					cancel()
					return nil, ctx.Err()
				case "changed":
					if err := requestMagicDNS(ctx, false); err != nil {
						t.Fatal(err)
					}
				}
				return []netip.Addr{addr}, nil
			})
			skip := tc.want == "unavailable" || tc.want == "internal" || (tc.want == "inactive" && tc.name != "changed")
			if got != tc.want || calls > 1 || (calls == 0) != skip {
				t.Fatalf("got %s with %d lookups, want %s", got, calls, tc.want)
			}
		})
	}
}
