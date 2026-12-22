// Copyright (c) 2026 KyuubiRan
// SPDX-License-Identifier: BSD-3-Clause

package main

import (
	"context"
	"net/netip"
	"strings"
	"time"

	"golang.org/x/net/dns/dnsmessage"
)

// A check is an explicit, read-only action. Neither the RPC caller nor the
// proxy state file supplies a lookup name. Only a result code leaves the helper.
func (b *backend) checkMagicDNS(ctx context.Context, lookup func(context.Context, string, string) ([]netip.Addr, error)) string {
	ctx, cancel := context.WithTimeout(ctx, 8*time.Second)
	defer cancel()

	request, err := readMagicDNSRequest()
	if err != nil || !request.Enabled {
		return "inactive"
	}
	active := func() bool {
		m := readMagicDNSState(magicDNSStatePath, time.Now())
		current, err := readMagicDNSRequest()
		return err == nil && current == request && m != nil && m.Running && m.Enabled &&
			m.generation == request.Generation && !m.ApplyFailed && m.Daemon == "Running" &&
			m.Mode != "off" && m.Rules
	}
	if !active() {
		return "inactive"
	}

	var st struct {
		magicDNSDomain
		BackendState string
		Self         struct{ DNSName string }
		TailscaleIPs []netip.Addr
	}
	if b.api(ctx, "GET", "status?peers=false", nil, &st) != nil || st.BackendState != "Running" {
		return "inactive"
	}
	name, suffix := normalizeDNSName(st.Self.DNSName), st.suffix()
	if suffix == "" || !validDNSName(name) || !strings.HasSuffix(name, "."+suffix) {
		return "unavailable"
	}

	// MagicDNS normally publishes A for dual-stack nodes and AAAA for
	// IPv6-only nodes. Query the same family on both paths.
	var target netip.Addr
	for _, ip := range st.TailscaleIPs {
		if ip.IsGlobalUnicast() {
			target = ip.Unmap()
			if target.Is4() {
				break
			}
		}
	}
	if !target.IsValid() {
		return "unavailable"
	}
	network, record := "ip4", "A"
	if target.Is6() {
		network, record = "ip6", "AAAA"
	}
	wire, err := b.queryLocal(ctx, name, record)
	if err != nil || !matchesMagicDNSAnswer(wire, name, target) {
		return "internal"
	}
	if !active() {
		return "inactive"
	}

	// Android CGO builds use bionic's system resolver. The trailing dot
	// prevents search-domain expansion. Never send raw resolver errors to JS.
	ips, err := lookup(ctx, network, name+".")
	if !active() {
		return "inactive"
	}
	if ctx.Err() != nil {
		return "timeout"
	}
	if err != nil || len(ips) == 0 {
		return "system"
	}
	for _, ip := range ips {
		if ip.Unmap() != target {
			return "mismatch"
		}
	}
	return "passed"
}

func matchesMagicDNSAnswer(wire []byte, name string, target netip.Addr) bool {
	var msg dnsmessage.Message
	if msg.Unpack(wire) != nil || !msg.Response || msg.Truncated || msg.RCode != dnsmessage.RCodeSuccess ||
		len(msg.Questions) != 1 || len(msg.Answers) == 0 {
		return false
	}
	q := msg.Questions[0]
	want := dnsmessage.TypeA
	if target.Is6() {
		want = dnsmessage.TypeAAAA
	}
	if q.Class != dnsmessage.ClassINET || q.Type != want || !strings.EqualFold(q.Name.String(), name+".") {
		return false
	}
	for _, rr := range msg.Answers {
		if rr.Header.Class != q.Class || rr.Header.Type != q.Type || !strings.EqualFold(rr.Header.Name.String(), q.Name.String()) {
			return false
		}
		var ip netip.Addr
		switch addr := rr.Body.(type) {
		case *dnsmessage.AResource:
			ip = netip.AddrFrom4(addr.A)
		case *dnsmessage.AAAAResource:
			ip = netip.AddrFrom16(addr.AAAA)
		}
		if ip != target {
			return false
		}
	}
	return true
}
