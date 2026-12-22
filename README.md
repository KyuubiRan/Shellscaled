# Shellscaled

在已 Root 的 Android 上原生运行 Tailscale，不占用 Android VPN。

**简体中文** · [English](README.en.md)

[![Release](https://img.shields.io/github/v/release/KyuubiRan/Shellscaled?style=flat-square&logo=github&label=Release&include_prereleases)](https://github.com/KyuubiRan/Shellscaled/releases)

[下载最新版本](https://github.com/KyuubiRan/Shellscaled/releases) · Magisk / KernelSU · ARM64

APatch 适配处于实验阶段，请使用包含该适配的预发布版本；APatch 下的服务启动仍在验证中。

> **冲突提示：请与 `magisk-tailscaled` 二选一。** 两者不能同时启用。切换前请停用旧模块并重启，再安装 Shellscaled；旧模块的登录状态不会自动迁移。

<p align="center">
  <img src="docs/images/webui-overview.png" alt="连接状态" width="240">
  <img src="docs/images/webui-devices.png" alt="设备列表" width="240">
  <img src="docs/images/webui-settings.png" alt="常用设置" width="240">
</p>

<details>
<summary>首次登录</summary>

<p align="center"><img src="docs/images/webui-login.png" alt="登录 Tailscale" width="280"></p>

</details>

## 功能

- 在管理器中一键连接或断开，模块卡片显示连接状态。
- KernelSU 页面提供地址复制、设备列表、常用开关和 Tailscale 命令，并可前往控制台或项目主页。
- 支持简体中文、繁体中文和英文，可跟随系统语言或手动选择。
- 离线安装，更新保留账号与设置。

## 安装

1. 从 [Release](https://github.com/KyuubiRan/Shellscaled/releases) 下载 **arm64** ZIP 安装包。
2. 在 **Magisk**、**KernelSU** 或 **APatch** 管理器中选择「从本地安装」，安装该 ZIP。
3. 安装模块后，数秒内即自动生效，无需重启（设计上适用于各管理器，已在 KernelSU Next 上验证）；仅当 `tailscaled` 二进制有变化时才会重启它（tailnet 中断数秒），否则不会中断 tailnet。若无法即时生效，则回退为重启设备时启用。点击模块的运行按钮连接，首次使用时按提示登录。KernelSU 用户也可打开模块页面，点击「登录 Tailscale」完成登录。

<details>
<summary>通过终端登录</summary>

   ```sh
   su -c 'tailscale login'
   ```

</details>

## 使用

管理器中的模块按钮可切换连接状态。KernelSU 用户还可打开设置页面，管理子网路由、入站连接和出口节点的局域网访问；开关更改后立即生效。
操作成功提示会在 3 秒后自动消失，切换页面时立即清除；离页后完成的操作不会再次显示旧提示。

设置中的「网络角色」可通过开关启用或停用出口节点，开启后选择节点即自动应用。也可发布本机为出口节点或输入 CIDR 子网路由。发布后需在 Tailscale 控制台批准；Android 转发、NAT 与 SELinux 的实际可用性需要单独验证。

在「设置」的「网络角色」中开启「MagicDNS 分流解析」（默认关闭）。连接后点击「测试解析」，即可检查 Android 和 Tailscale 能否将本机完整域名解析到正确地址，无需其他设备在线。使用独立 DNS 的浏览器可能得到不同结果，详见 [Android 网络说明](docs/android-network.md)。

独立的「Taildrop」页面默认保存到外部存储的 `Download/Taildrop`。可浏览主外部存储下的普通目录，点击「选择此目录」即保存，浏览时不会自动刷新。服务运行时自动接收文件，也可手动立即接收；应用私有目录受到保护。接收流程见 [Taildrop 说明](docs/taildrop.md)；模块免重启更新的机制见 [即时更新说明](docs/hot-update.md)。

在 `adb shell` 或终端执行 `su` 后，可直接使用 `tailscale`。`tailscaled` 可启动、停止、重启服务或查看状态。

点击本机地址即可复制；设备页可搜索本机可见的设备，查看在线状态并复制名称或地址。

只更新 Tailscale 时，可在设置中的「二进制更新」选择稳定版或预览版后检查并安装，账号与设置会保留。更新模块界面与功能时，安装新的模块包；安装后数秒内即切换到新版，无需重启（设计上适用于各管理器，已在 KernelSU Next 上验证）；仅当 `tailscaled` 二进制有变化时才会重启它（tailnet 中断数秒），否则不会中断 tailnet，关闭后重新打开 WebUI 即可。若无法即时生效，则回退为重启设备时启用。卸载模块会删除本模块的账号与设置。

## 来源与许可

Shellscaled 是第三方项目，基于 [Tailscale](https://github.com/tailscale/tailscale)，Android 移植参考 [anasfanani/tailscale-android-cli](https://github.com/anasfanani/tailscale-android-cli)，源自 [anasfanani/magisk-tailscaled](https://github.com/anasfanani/magisk-tailscaled)。

采用 [BSD-3-Clause 许可](LICENSE)，保留上游版权与专利声明。与 Tailscale Inc. 无隶属关系。
