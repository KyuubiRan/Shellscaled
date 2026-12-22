# Shellscaled

Run Tailscale natively on rooted Android without occupying Android’s VPN slot.

[简体中文](README.md) · **English**

[![Release](https://img.shields.io/github/v/release/KyuubiRan/Shellscaled?style=flat-square&logo=github&label=Release&include_prereleases)](https://github.com/KyuubiRan/Shellscaled/releases)

[Download the latest release](https://github.com/KyuubiRan/Shellscaled/releases) · Magisk / KernelSU · ARM64

APatch support is experimental. Use a Pre-release containing the APatch changes; service startup under APatch is still being verified.

> **Choose either Shellscaled or `magisk-tailscaled`.** Do not enable both. To switch, disable the old module and reboot before installing Shellscaled. Its sign-in state is not migrated automatically.

<p align="center">
  <img src="docs/images/webui-overview-en.png" alt="Connection status" width="240">
  <img src="docs/images/webui-devices-en.png" alt="Devices" width="240">
  <img src="docs/images/webui-settings-en.png" alt="Preferences" width="240">
</p>

<details>
<summary>First-time sign-in</summary>

<p align="center"><img src="docs/images/webui-login-en.png" alt="Sign in to Tailscale" width="280"></p>

</details>

## Features

- Connect or disconnect from your module manager and see connection status on the module card.
- KernelSU pages with address copying, a device list, preferences, Tailscale commands and links to the admin console and project home.
- Simplified Chinese, Traditional Chinese and English, following your system language or a manual selection.
- Offline installation, with your account and preferences preserved during updates.

## Installation

1. Download the **arm64** ZIP package from [Releases](https://github.com/KyuubiRan/Shellscaled/releases).
2. In **Magisk**, **KernelSU** or **APatch Manager**, choose **Install from storage** and select the ZIP.
3. Installing the module applies within seconds without a reboot (designed for all managers, verified on KernelSU Next). `tailscaled` restarts only when its binary changed, which interrupts the tailnet for a few seconds; otherwise the tailnet is not interrupted. If live update is not possible, the module activates at **reboot** instead. Tap the module action button to connect and follow the sign-in instructions. KernelSU users can also open the module page and choose **Sign in to Tailscale**.

<details>
<summary>Sign in from a terminal</summary>

   ```sh
   su -c 'tailscale login'
   ```

</details>

## Usage

After running `su` in `adb shell` or a terminal, use `tailscale` directly. Use `tailscaled` to start, stop, restart or check the service.

Use the module action button in your manager to connect or disconnect. KernelSU users can also open the settings page to manage subnet routes, incoming connections and LAN access when using an exit node. Switch changes take effect immediately.

**Network roles** lets you select, switch or stop using an exit node, advertise this device as an exit node, and advertise CIDR subnet routes. Advertisements require approval in the Tailscale console. Android forwarding, NAT and SELinux behavior require separate validation.

Under **Settings → Network roles**, enable **MagicDNS split resolver** (off by default). Once connected, tap **Test resolution** to check whether both Android and Tailscale resolve this device’s full name to its address. No other device needs to be online. Browsers with their own DNS may get different results. See [Android networking](docs/android-network.md) for details.


**Receive files** defaults to `Download/Taildrop` in shared storage. Browse ordinary directories in primary shared storage, save your choice, and receive pending files. App-private directories are protected. See [Taildrop](docs/taildrop.md) for the receive workflow. See [Live update](docs/hot-update.md) for how module updates apply without a reboot.

**Receive files** defaults to `Download/Taildrop` in shared storage. Browse ordinary directories in primary shared storage, save your choice, and receive pending files. App-private directories are protected. See [Taildrop](docs/taildrop.md) for the receive workflow.

Tap a local address to copy it. The Devices page lets you search visible devices, check online status and copy names or addresses.

To update Tailscale on its own, choose Stable or Preview under **Binary updates** in Settings. Your account and preferences are retained. For module interface and feature updates, install the new module package. Installing it switches to the new module within seconds without a reboot (designed for all managers, verified on KernelSU Next); `tailscaled` restarts only when its binary changed, which interrupts the tailnet for a few seconds; otherwise the tailnet is not interrupted. Close and reopen the WebUI. If live update is not possible, the module activates at reboot instead. Uninstalling the module deletes its account and preferences.

## Credits and license

Shellscaled is a third-party project based on [Tailscale](https://github.com/tailscale/tailscale), with Android adaptations informed by [anasfanani/tailscale-android-cli](https://github.com/anasfanani/tailscale-android-cli), and originating from [anasfanani/magisk-tailscaled](https://github.com/anasfanani/magisk-tailscaled).

Distributed under the [BSD-3-Clause license](LICENSE), retaining upstream copyright and patent notices. Not affiliated with Tailscale Inc.
