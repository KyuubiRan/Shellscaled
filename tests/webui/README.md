# Android WebView regressions

This standalone fixture packages the current `module/webroot` files unchanged and
loads them in a real Android WebView on the expected KernelSU asset origin. Its
fake `ksu.spawn` / `ksu.exec` decode the fixed RPC envelope and change only synthetic state
inside the test APK. It never runs a shell, needs no root or network permission,
and cannot read the module socket, account, filesystem, or device inventory.
All other URLs and navigations are blocked. Only language is stored in the
fixture's separate WebView storage. Logcat contains test names and counts only.

Build with the installed SDK platform 36 / build-tools 36.0.0; no Gradle, npm,
downloads, or host JavaScript runtime is used:

```sh
python3 scripts/build-webui-fixture.py
```

Run only on the guarded `Medium_Phone` emulator:

```sh
python3 scripts/emulator.py install -r .work/webui-fixture/webui-fixture.apk
python3 scripts/emulator.py shell am start -S -n dev.shellscaled.webuitest/.MainActivity
python3 scripts/emulator.py logcat -d -s ShellscaledUiTest:I '*:S'
```

Inspect the latest `START` through `DONE pass=N fail=0` block. Tests run
automatically after page load. Rebuild after any WebUI edit; ignored
`.work/webui-fixture/snapshot.json` records the exact packaged asset hashes.
No fixture files enter the module package.

Coverage includes all translation keys and static DOM text/aria/placeholders in
Simplified Chinese, Traditional Chinese and English, system-locale propagation,
language-only storage, one connection button, cancellation while connecting,
immediate single-field switch requests, serialized busy interactions, failure
rollback with a fresh status, and preservation of unrelated external preference
changes. Delayed status snapshots exercise the same global serialization boundary.
Held writes also check that rows and their position remain unchanged and that
temporarily disabled controls keep their opacity. The single update action is
checked for ripple feedback, a spinning icon before the label, duplicate-click
blocking, Check → Update transitions, channel invalidation and error retries.
The asynchronous bridge fixture streams JSON lines and verifies fixed program
and argument boundaries. Held requests check that progress keeps animating and
that the first click during a status read queues exactly one check. An exec-only
bridge covers the compatibility fallback. Copy tests hold/reject synthetic
clipboard promises and check focus, brightness, selection, scroll and geometry
through all translated feedback states.
Transient success feedback clears when leaving a tab, and delayed completions
cannot restore an old page's notice even after returning to that tab. One shared
3.15-second Android WebView wait checks expiration of exit-node, advertisement,
binary-check and global refresh success together. Confirmed preferences, latest
binary version and the Update action must remain after the notices expire; a
refresh cannot recreate the expired text. Showing or hiding the fixed global
notice must not shift the page layout. Held status errors also stay with their
origin page. Copy cases cover completed feedback, pending writes and rejections
across tab changes, including an old completion arriving during a newer copy.
Confirmed settings survive language switches and device refreshes.
Fault cases also apply a setting before returning an error and then fail status
reads: all setting switches remain disabled until a valid live preferences
snapshot arrives, with feedback local to Settings in all three languages.
Unavailable-service default values and malformed preferences cannot confirm
the displayed settings. A pending change across pagehide/pageshow likewise
requires a successful fresh read before another edit is allowed. Command
examples display the four literal commands in every language, the language card
comes first, and manual saving is absent. Coverage also includes text-only output,
all five tabs in three languages at 320/360 CSS-pixel viewport widths, their
native Android key navigation/order/wrapping and unclipped labels, and removal
of compatibility/developer copy. The device fixture includes online/offline,
unnamed, addressless, long-name, dual-stack and HTML-shaped synthetic examples.
Search, per-field copying, localized control-only feedback, Clipboard API mocks,
DOM copy fallback/failure, and the fixed console RPC are exercised. No mock
opens a browser or reads/writes Android's clipboard. System language cases
override `navigator.languages` only inside this test WebView, not Android itself.
Deferred clipboard promises also exercise pagehide/pageshow: an old login-link
copy cannot mark a new link as copied, invoke fallback while away, or clear a
newer operation's pending/disabled state. All synthetic login URLs use
`https://example.test/`; screenshot mode keeps the login URL empty.
Binary checks and updates use only the fixture's memory: newer/current versions,
unsupported manifests, check/update errors, and deliberately held busy responses
exercise explicit checks, button gating, card-local feedback, and preservation
of confirmed settings and synthetic identity. Switching tabs or languages does not
start a binary check, and the fake update cannot fetch or replace executables.
Stable/preview selection uses the fake native channel RPC, clears previous check
results, preserves confirmed preferences, and restores the saved selection after an error.
Changing channel never checks or updates binaries, and does not add localStorage
keys. A status refresh also preserves an available update with the same Tailscale
version, as a newer module revision may contain a different binary.
The overview's About card uses a fixed, parameter-free project action. Its single
regression case covers tab changes without an automatic action, a held busy
response, duplicate-click prevention, actual Android WebView Enter-key activation,
local errors, accessible button labeling, and no browser/WebView navigation.
The existing translation and narrow-layout checks include the new card.
Two sign-in cases use only synthetic `NeedsLogin` / `NeedsMachineAuth` states
and `https://example.test/` links. They cover a missing/existing link, copying,
one parameter-free native sign-in request, held busy responses and duplicate
clicks, successful status refresh, local failures, preserved confirmed preferences,
and a hidden/disabled sign-in panel after connection or while awaiting approval.
The visible sign-in panel is also checked in all three languages at 320 CSS pixels.
No case signs out, authenticates, or opens a real account/browser.

Network-role cases use synthetic exit-node offers and preferences only. They check
that enabling the exit-node switch only opens an empty picker, closing an
unconfigured picker sends no write, and selecting either online offer immediately
applies exactly once. Offline/unknown choices are rejected. Held writes show the
row spinner and disable repeat changes; switching off clears the confirmed
selection through a masked request. Failed responses require a fresh status read,
including responses that fail after applying the write. Cases also check preservation of
externally edited advertisement fields, captured drafts that retain later edits,
route validation and failed-write reconciliation. Held exit-node list snapshots
complete out of order across pagehide/pageshow; held writes and fallback status
reads cannot restore a departed page's data. IPv6 cases cover duplicate blocking,
pending/successful changes and an older daemon that saves the preference but
cannot apply it. None of these tests installs routes, changes firewall rules,
accesses a real account or claims packet delivery.

The MagicDNS check uses a synthetic, parameter-free RPC. The fixture verifies
that checks require a click and an applied switch, duplicate clicks are blocked,
results stay local and translate without another lookup, and late replies or
stale status cannot restore an old result. The fixture never resolves a name.

Taildrop cases use an in-memory directory tree, saved path and waiting-file flag
on its own tab. The saved path is read-only and choosing the current directory
saves it immediately through a strict path-only RPC. Held saves show the choose
button's spinner, block duplicates and keep the old confirmed path until completion;
failed saves retain the browsed location for retry across a language change.
The tree includes 30 synthetic folders so a real Android WebView can check scroll,
focus and directory-node identity over a complete 16-second wait: the Taildrop
tab must not poll status or exit nodes while choosing. An explicit status refresh
must retain unchanged directory DOM and scroll. Other cases cover parent-folder
navigation, device refresh queued behind a held browse, receive spinners/duplicate
blocking, empty queue errors and old-page browser completions.
Taildrop's saved/received successes each schedule a 3000ms timeout. A WebView-only
timer wrapper captures those callbacks to verify expiration and that an already
queued old timeout cannot erase newer feedback, without extra three-second
waits. Both successes clear immediately when leaving the tab. Held saves and
receives still apply their data but do not restore success text on another page
or after a tab roundtrip; retry errors remain local to Taildrop. These fixtures cannot read shared
storage, receive a real file or call the module helper. The separate native
`TestTaildropAndroidSharedStorage` is explicitly enabled only on Medium_Phone
with `SHELLSCALED_STORAGE_TEST=1`; it requires Enforcing and checks FUSE behavior
inside its own disposable Download subdirectory.

This fixture supplements actual KernelSU bridge and native helper acceptance;
it does not assert that a root manager, Tailscale or networking works.

For documentation screenshots, pass a tab (`overview`, `devices`, `taildrop`, `settings`, or `command`)
and language (`zh-CN`, `zh-TW`, or `en`, default `zh-CN`). This skips all automatic
tests and prepares the real UI through its language and tab controls. Data stays
synthetic: version `1.104.2`, state `Running`, and example addresses
`100.64.0.10` / `fd7a:115c:a1e0::10`. The command tab shows a simulated
`tailscale version` result, without test injection strings or debug copy.

```sh
python3 scripts/emulator.py shell am start -S -n dev.shellscaled.webuitest/.MainActivity --es screenshot overview --es locale zh-CN
python3 scripts/emulator.py logcat -d -s ShellscaledUiTest:I '*:S'
```

Wait for the matching `SCREENSHOT READY overview zh-CN` log before capturing.
Repeat with `devices`, `taildrop`, `settings` and `command` for the other tabs. The device
page uses three harmless documentation examples, excluding the adversarial test
strings. This mode still has no
root, networking, real module access, or test overlay. Omit `screenshot` to run
the normal regression cases again.

For a sign-in preview, use `--es screenshot login --es locale zh-CN` (the other
two languages also work). This stays on the overview tab with synthetic
`NeedsLogin`, no addresses and an empty sign-in URL. It never requests login or
generates an example token. Wait for `SCREENSHOT READY login zh-CN`; the visible
panel has an enabled sign-in button and a disabled copy button, and is scrolled
into view only when needed. The ordinary tests and other screenshot modes are
unchanged.

The separate `ClipboardProbeActivity` is the only optional component that reads
the real clipboard. After copying in the real KernelSU WebUI, explicitly launch
it with the expected text's SHA256 (UTF-8, no added newline):

```sh
python3 scripts/emulator.py shell am start -S -n dev.shellscaled.webuitest/.ClipboardProbeActivity --es expectedSha256 EXPECTED_HEX
```

The probe requires the shell's `DUMP` permission, has no intent filter, waits for
foreground focus, and retries for at most one second. It compares literal text
in memory and logs only `PASS clipboard-match` or `FAIL clipboard-match`. It
does not display, save or log the clipboard contents or hash, coerce URI/Intent
items, or write to the clipboard. It is never run by the ordinary fixture suite;
remove the test APK after manual acceptance.

`scripts/test-webui.py` validates the real native devices projection in memory,
checks that ordinary status omits peers, and rejects devices/console requests
with command, URL, argv, environment, settings or component overrides. It does
not print or save the actual inventory and never invokes a valid console action;
the real external console launch is a separate manual acceptance step. The
native fixed target is `https://console.tailscale.com/admin/machines`. The native
runner also performs a read-only `binary-check`, checks its version/flag projection,
and rejects binary action requests containing arbitrary source, version, path,
checksum, architecture, or command fields. It never sends a valid `binary-update`;
real updates are a separate integration acceptance step. It saves both supported
channels, checks status reflects the preference without changing account/settings,
rejects invalid channels and mixed action fields, and restores the original
channel in `finally`, including when another native assertion fails.
The real About link is also manual-only; the native helper fixes its destination
to `https://github.com/KyuubiRan/Shellscaled`, and the ordinary fixture never opens it.
