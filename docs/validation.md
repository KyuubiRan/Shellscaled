# 验证记录

## 2026-12-22 MagicDNS 解析测试

仅在 guard 校验的 `Medium_Phone` 上执行。20 项原生定向测试全部通过，
覆盖 RPC 参数边界、IPv4 优先及仅 IPv6、异常 DNS 报文、系统返回错误地址、
超时、过期状态及开关代次变化。Android WebView 夹具 63 项通过，覆盖三语言、
手动触发、重复点击、状态失效和跨页迟到响应。

在 SELinux Enforcing 的 KernelSU 模拟器上单独运行新 helper，使用已安装的
1.106.7 服务。关闭时检查返回未就绪，临时开启并等待代理确认后，LocalAPI
与 Android 实际解析结果均匹配本机地址。测试后恢复关闭并核对设置与连接状态。
本次未测独立 DoH 浏览器或具体内网服务的访问。

## 2026-12-20 Tailscale 1.106.7

在两个仓库的 `dev` 同步官方 `v1.106.7`（`d2641f8fb86254fe12d145ff57e6846603ef0257`）。
上游允许 NAS 通过符号链接指定 Taildrop 收件根目录。Android 的 root 服务保留
原有限制，首次打开和初始化后替换目录两种情况都拒绝跟随该链接。
本地 ARM64 预览包使用 CLI 源码 `711aabc56` 和模块源码 `f0bd349` 构建，
已检查 ZIP、清单、载荷校验和、ELF 架构以及 Tailscale 许可与专利声明。

运行测试仅使用 guard 校验的 `Medium_Phone`（Android 17、ARM64、4 KiB、
KernelSU 3.3.1 / 32680）。启动时发现已有 ksud 与 BusyBox 为零字节，
用已核对 SHA-256 的同版官方 ksud 修复后重启。7 个测试程序共 55 项顶层
测试通过，无跳过。覆盖 Taildrop、控制连接拨号优先级、服务地址保留、
上次握手协议、UDP 重试、LocalAPI 和 CLI。路由测试在独立网络命名空间执行。

从模拟器原有的 1.104.2-r9 覆盖安装本地 1.106.7-r0，重启前即恢复
`Running`。7 组服务生命周期检查通过。服务测试结束时 daemon 尚在重连，
等待 `Running` 后执行的 11 组 WebUI 后端检查全部通过。前端资源与上次验证
的 WebView 夹具哈希一致，本轮未重复运行前端夹具。首个在线节点的 IPv4 /
IPv6 TSMP 成功，系统 ICMP 未响应。另一个在线节点的双栈 TSMP 和系统 ICMP
均成功。

重启后服务自动恢复，普通 adb shell 通过交互式 `su` 和 `su -c` 均可使用
全局 CLI。即时升级后和重启后分别核对了 22 个持久安装文件、账号、原有偏好、
语言与更新通道，均符合预期。旧模块树已清理，SELinux 保持 `Enforcing`。
本轮未验证 Magisk、APatch、VPN 共存、出口节点或子网转发。

## 2026-12-07 Tailscale 1.106.4

在两个仓库的 `dev` 合入官方 `v1.106.4`，源码保留上游提交
`495fc46e0376ace00c2c941cafd9d43a7be01e73` 的历史。
适配上游用户组查询的导入变化与 Taildrop 文件系统后端的指针类型，
并在 Android 上启用上游文件系统边界测试。Go 1.27.4 与已安装的
Android NDK 完成 ARM64 CGO / PIE 模块构建。

运行目标为通过 guard 校验的 `Medium_Phone`（ARM64、4 KiB），SELinux 为
`Enforcing`。18 个测试程序共 241 项顶层测试通过，包括传统和混合后量子
WireGuard 握手、双节点内存夹具、TUN 多队列与取消、UDP 错误重试及重绑定、
Taildrop 的 24 项测试、状态通知及 helper 的 107 项测试。
netlink 规则与端口匹配测试在独立 network namespace 执行，共享存储测试使用
专用合成目录。默认跳过的 helper 测试已分别启用并通过。
模拟器中的临时测试程序与目录在验证后清理。

随后在同一模拟器的 KernelSU 3.3.1（32680）环境实装本地
`Shellscaled-1.106.4-r0-arm64.zip`，从已安装的 1.104.2-r9 完成即时升级。
启动准备时发现模拟器的 `ksud` 和 BusyBox 为零字节，使用项目内已校验的
同版本官方 `ksud install` 修复用户态工具，并重新启动模拟器。
安装器的离线校验与架构校验通过，新版在重启前即恢复 `Running`。

实装后的 7 组服务生命周期检查、11 组生产 helper 验收和 Android WebView 的
62 项界面回归通过。KernelSU 的真实模块 WebUI 已打开，显示版本 1.106.4
和已连接状态。普通 UID 2000 的 adb shell 通过交互式 `su` 与 `su -c`
均可使用全局 CLI，重复启动保持幂等。对一个在线 peer 的 IPv4 / IPv6
TSMP 与系统 ICMP 均通过。

即时升级后和再次重启后均核对账号、全部原有非账号偏好、已有语言和更新通道，
使用临时随机盐的指纹比较，验证完成后清除基线。重启后服务自动恢复
`Running`，22 个持久安装文件与 ZIP 逐一匹配，待更新目录、更新标记和旧树
均已清理。SELinux 全程为 `Enforcing`。测试 APK、设备临时工具和私有截图
已清理，模拟器保留新模块和原账号。

本次实装与重启验收覆盖上述 KernelSU 环境及单个 peer 的双栈连通。
Magisk / APatch 实装、VPN 共存、出口节点和子网转发仍待相应环境验收。

## 2026-11-02 APatch 命令入口适配

在 `Medium_Phone`（`emulator-5580`，ARM64）通过 guard 执行隔离夹具，
SELinux 为 `Enforcing`。CLI 的 11 组检查通过，覆盖 APatch / KernelSU
选择、兼容变量优先级、缺失与符号链接目录拒绝，以及原有命令归属、
固定 socket、服务入口、幂等安装、冲突保护和清理行为。

新增安装夹具在 Android shell 和本地已有官方 Magisk BusyBox 的 standalone
`ash` 下均通过：APatch 无 Magisk 兼容变量可被识别，Magisk / KernelSU
识别保留，损坏载荷、错误架构、缺失二进制及非运行态安装被拒绝。
Shell 语法与空白检查通过。夹具只使用私有临时载荷，没有安装模块、
启动真实 daemon、改动管理器目录或访问账号，设备临时文件已清理。

这些结果不代表真实 APatch 内核上的开机启动、WebUI、Android 11 兼容性
或联网验收；[#1](https://github.com/KyuubiRan/Shellscaled/issues/1) 的服务问题
仍需报告者提供版本、安装日志和经过脱敏的启动错误信息。

## 2026-10-28 安全审查修复回归

本轮修复在两个仓库的 `dev` 工作区完成验证。所有运行测试均通过 guard
限定到 `Medium_Phone`，SELinux 始终为 `Enforcing`；未使用真实 Taildrop
收件目录、修改账号或重新登录。

修复控制锁 owner 半写时被抢占、切换更新频道导致同版本 CLI run 降级、
中断的元数据暂存文件阻塞后续更新、设置确认失败后仍可继续编辑，以及
Taildrop 从零重传保留旧文件尾部这五项问题。

- Taildrop 修前复现：向中断的 26 字节文件重传 `NEW`，返回成功并报告 3 字节，
  实际落盘仍为 26 字节。修后 12 个包内测试、34 个子测试全部通过，无跳过。
  新增短重传、空重传、正偏移恢复、重复请求不触碰活跃文件、打开失败释放占位。
  原先跳过的 5 项 Peer API 文件校验也已实际执行。
- 原生 helper：在模拟器 root 下通过全部 46 个顶层测试，包括命令与 URL 边界、
  单字段设置、更新回滚、run 排序、旧元数据身份迁移、暂存恢复和半写锁。
- Android 平台回归：路由条件、用户查询、netlink 解析/订阅及 DERP TLS 共 8 个
  测试通过。TLS 证书拒绝及调用方 deadline 使用隔离的本地服务器。
- Shell 夹具：实际模块脚本在私有目录中通过 5 组控制锁测试和 10 组 CLI 入口测试。
- Android WebView：`DONE pass=29 fail=0`，覆盖写入与确认同时失败、不可用或无效
  偏好快照、页面生命周期竞态，以及三种语言的局部反馈。
- Android 测试交叉编译、Go 格式、Shell/JavaScript/Python 语法及空白检查通过。

以上包内与夹具验证不代表真实双节点 Taildrop、VPN 共存、端到端连通或重启持久性。
依赖 SSH 的双节点 Taildrop 集成 harness 未包含在 `ts_omit_ssh` 测试构建中。

## 2026-10-28 r9 实装升级与重启验收

使用公开 `v1.104.2-r9` ARM64 ZIP，在 `Medium_Phone` 的 KernelSU 3.3.1 /
4 KiB 环境通过管理器的 `ksud module install` 从 r8 升级。ZIP 摘要与公开资产
一致，安装器离线校验通过；未改动 SDK 镜像、账号或认证流程。

- 安装到待更新目录时，原 r8 服务继续运行。重启后确认新 boot、r9 元数据、
  CLI source `0d256a1f0ee5f50362f3315de949b4333aca3de9` 和全部持久 payload
  与发布 ZIP 一致；安装器脚本按 KernelSU 规则移除，module.prop 描述按运行状态更新。
- 升级前、安装后、首次重启后、回归后及第二次重启完成服务初始化后，均验证
  `Running`、可信 supervisor/daemon 和 SELinux `Enforcing`。账号标识、地址、
  全部非账号偏好、WebUI 开关、更新通道与语言逐项匹配；仅在忽略目录保存临时
  带随机盐的校验值，验收后清理，未保存原始账号或偏好输出。
- 生产模块的全局 CLI 在普通 adb shell 的 `su -c` 环境可用，重复启动保持幂等。
  7 组服务 smoke、5 组控制锁和 10 组 CLI 入口回归通过，包括外部 PID 隔离、
  崩溃恢复、禁用与待移除控制；测试标记及临时文件已清理。
- 生产 helper 的认证后验收通过：23 种命令逃逸输入全部拒绝，无副作用；
  单字段设置、通道、语言、上下线与卡片动作均保持账号并恢复原设置。
- 再次通过 46 项原生 helper、12 项 Taildrop（34 子测试）、8 项 Android 平台
  测试及 Android WebView 的 29 项回归。WebView APK 资源与 r9 源码逐字节匹配。
  夹具 APK 已卸载，模拟器保留已验收的 r9 模块和原账号。

此验收确认当前 KernelSU 环境中的升级与重启持久性；未新增真实双节点 Taildrop、
VPN 共存、端到端连通或 Magisk 环境的实装验证。

## 先前验证记录

日期：2026-10-27～28。运行目标仅为 `Medium_Phone` Android Emulator（ARM64）；未触碰实体设备。r2 Tailscale 源码固定为 `961030f6207dd20b67b18f060673a29d0657ee66`，版本 1.104.2。

## 已观察的环境

- 原 AVD 为 Google APIs Android 37.1、16 KB 页，支持 `adb root`，SELinux enforcing。
- 为测试 KernelSU，使用项目私有启动覆盖文件运行官方 4 KB `6.12.58-android16-6` 内核及匹配设备模块；SDK 镜像未改写。
- KernelSU `v3.3.1` 已实际加载，内核接口报告版本 32680、LKM 模式，用户态组件和 Manager 已安装。
- 4 KB 启动后 Android 完成开机，Wi-Fi / 以太网接口正常。该测试环境的准备文件及来源校验清单集中于忽略的 `.work/ksu`，约 49 MB。

## 已完成的模拟器验证

| 项目 | 结果 |
| --- | --- |
| Tailscale 1.104.2 ARM64 CGO / PIE 构建 | 本机构建，模拟器报告相同版本与源码提交 |
| KernelSU 3.3.1 离线安装和开机启动 | 4 KB 内核上通过 |
| Magisk 31.1 离线安装和开机启动 | 原始 16 KB 内核上通过 |
| 两种 root 环境的服务烟雾测试 | 各 7 项通过 |
| Android 路由谓词、无效用户查询、FIB 消息解析及双栈事件订阅测试 | 交叉编译后仅在模拟器执行，通过 |
| 损坏载荷 / 错误架构 | 安装被正确拒绝，原模块继续运行 |
| 日志限额 | 两份日志各追加超过 1 MiB，监督进程均收敛至 64 KiB，daemon 保持运行 |
| IPv4 / IPv6 策略规则删除恢复 | 分别删除本模块精确规则后自动恢复 |
| 停止后的规则清理 | IPv4 / IPv6 本模块策略规则移除 |

每组烟雾测试覆盖：start/status 幂等、私有目录权限与 socket、重复 stop 和状态保留、伪造 PID 不能误杀无关进程、daemon 被杀后的恢复、disable 行为、pending remove 行为。测试没有认证或清除账号状态。

`tests/network-policy.sh` 在真实 Android VpnService 存在时添加临时合成目标路由，已验证 IPv4 / IPv6 Tailnet 目标走 `tailscale0`、带 bypass mark 的外层传输选择底层网络、普通互联网目标仍走 VPN，并确认重启 daemon 不撤销 VpnService。测试结束清除夹具和临时路由。这是 FIB / 生命周期验证，**不能替代登录后的加密报文交付验证**。

首次离线安装发现管理器不提取 `META-INF`，已将校验清单限定到实际安装的载荷并重测两种管理器。首次 Magisk 镜像启动缺少用户态工具，通过官方 `fix_env` 初始化完成，未写 boot 分区。

后续专门的 IPv6 删除测试发现上游只订阅 IPv4 rule 事件，且误用 route 消息解析 FIB rule。已修复双栈订阅、FRA_PRIORITY / FRA_TABLE 解码与 32 位表编号处理；模拟器回归确认 IPv6 恢复生效，不再因 Android UID_RANGE 属性刷解析错误日志。

SELinux 全局保持 enforcing。root 进程使用各管理器提供的域；KernelSU 默认 root 域的许可范围不等同于普通应用域，未额外将系统切到 permissive。

## 已认证的网络验收

所有者于 2026-10-28 手动完成登录。测试使用同一个已在线 peer，未扫描网络、操作远端文件或执行远端 shell。私有地址和完整状态只存放在忽略的本地测试目录，不写入本记录。

| 场景 | 结果 |
| --- | --- |
| 无测试 VPN | Tailscale ping、系统 ICMP、普通 PeerAPI TCP 请求通过，覆盖 Tailnet IPv4 / IPv6 |
| 全流量黑洞 VpnService 同时启用 | Tailnet 双栈 ICMP / TCP 仍通过，普通互联网 TCP 按夹具设计失败 |
| 停止测试 VPN | 互联网通信恢复，Tailscale 保持 Running |
| Wi-Fi 关闭约 2.3 秒，再重新开启 | 模拟器回退备用虚拟网络，恢复默认 Wi-Fi 后同 peer 双栈 ICMP / TCP 通过 |

Wi-Fi 切换中的备用承载由模拟器内核虚拟网络提供，即便 Android 框架显示 CELLULAR，也不视为真实蜂窝网络验收。没有使用实体设备或 VPN lockdown。出口节点、子网转发、热点、厂商网络策略和其他 root 代理组合仍未验证。

## WebUI 与状态回归

- 真实 KernelSU WebView 已加载本地 CSP 页面，状态查询、开关、命令提交和保存实际工作。
- 命令输入通过 base64 JSON 传给固定原生 helper，由 `exec.CommandContext` 直接执行固定二进制和白名单参数，不经过 shell。19 组命令逃逸、其他程序、任意 socket / 文件路径和危险子命令均被拒绝，副作用哨兵未产生。
- 原生参数边界、严格 RPC 解码、偏好局部修改、敏感字段不返回、输出限额等四组 Go 测试交叉编译后在模拟器运行通过。
- 连接 / 断开、外部模块按钮反复切换后，账号身份和原设置保持，模块说明即时对应连接状态。设置测试结束恢复原值。
- 修复了两个实际回归：状态更新竞争，以及 KernelSU 隐藏 sysfs 导致说明写到错误来源。现使用进程间锁，在锁内读取新状态，同时刷新本模块的 KSU 临时覆盖和 module.prop 回退。
- 修复设置页草稿覆盖其他字段：先保留一个未保存开关，通过命令页改变另一个字段，再返回保存；真实 WebView 验证两者都保留。
- 账号状态在升级与重启后保持；测试未清除或替换登录状态。

## r2：VPN 存在时重启与界面回归

r1 额外冷启动测试复现：保持全路由 VPN 时重启 daemon，Backend 会恢复
Running，但同一已验证 peer 的双栈 ICMP/TCP 均失败。排查确认 SO_MARK、
策略路由、控制登录/Map 正常；已知中继的 IPv6 TCP 可建立但 TLS 不通，
而 IPv4 TLS 正常。原实现只竞争 TCP，坏 IPv6 在此阶段抢先后阻止了工作
IPv4 的回退。不能把这归结为账号或直接禁用 IPv6。

Android HTTPS DERP 现竞争完整 TLS 握手，保留证书验证、TCP 超时、父
context 与失败连接清理，其他平台行为不变。模拟器回归验证：停滞 IPv6
在约 0.2 秒后回退 IPv4、健康 IPv6 仍能获胜、无效证书拒绝、150 ms 父
deadline 及连接关闭。真实同一 peer 在无 VPN、全 VPN、VPN 中重启三阶段
共 15 项 ping / 双栈 ICMP / 普通 TCP 检查通过。

WebUI 删除兼容/开发说明，合并连接按钮并支持取消连接。简中、繁中、
英文及跟随系统已实现；只存语言偏好。真实 Android WebView 的隔离夹具
11 项回归通过，覆盖字典/DOM/aria、语言透传、状态切换、取消、草稿保留、
部分保存、纯文本输出与英文三页布局。原生 helper 五组 Go 测试及真实
KernelSU 的 19 组命令拒绝、三语言错误/语言恢复/动态说明/账号保留通过。

源码历史已经恢复到真实官方 `v1.104.2`，其上只有五个 Android 补丁提交，
已验证共同祖先及重放前后 tree 完全相同。保留 r1 源标签以复现既有引用。
11,427 个上游提交的本地 Git 数据约 58 MB，没有另建源码副本或克隆 AOSP。
六张 README 图片为模拟器中真实 WebView 渲染的合成示例数据，不含实际
账号、Tailnet 地址或测试覆盖层。

## 发布与复现

- 包：`dist/Shellscaled-1.104.2-r2-arm64.zip`，显示版本 `1.104.2`，`versionCode=110400202`。SHA256 见同目录 `.zip.sha256`；构建提交记录在 ZIP 内的 `build-info.json`。
- 主仓库和 source submodule 使用 `dev` 开发、`main` 发布；源仓库先推送，再推送父仓库引用。所有者已授权开源主仓库与官方 Tailscale fork；该阶段 Actions 尚未启用。后续 CI 授权与验收见下文。
- 生命周期、双栈规则与实际 VPN 测试分别验证，不能用构建成功或 FIB 查询替代实际报文测试。复现方式见 [模拟器环境](emulator.md)。
- 旧构建、暂存载荷和一次性测试工具不逐版本保留。保留单份必要工具链 / 依赖缓存、启动覆盖、源码和最终 ZIP，集中于项目忽略目录。

以后若需要重新登录，仍应通知所有者；无人回复时暂停 goal，不读取其他私人凭证或账号状态替代登录。


## 设备面板、二进制更新与发布联动

所有运行验收仍只在 `Medium_Phone` 进行，SELinux 保持 enforcing。

- 原生 helper 的 38 组 Go 回归交叉编译后在模拟器全部通过，覆盖设备字段投影、固定浏览器 Intent、严格 RPC、三语言、下载源/摘要/ZIP/Android ELF 校验、稳定与预览排序、共享控制锁、更新事务及失败回滚。仅最新稳定版入口可见的较高版本也能正确选中；404 可以回退，其他 API 错误不能被忽略。
- Android WebView 隔离夹具 24 项通过。三语言、四页布局、设备搜索、复制及前后台异步竞争、单连接按钮、草稿保留、更新选择及按钮状态均覆盖。六张 README 图片重新在模拟器中以合成数据生成。
- 真实 KernelSU 原生桥通过设备查询、两种更新通道保存与恢复、二进制只读检查、23 项命令逃逸拒绝、模块卡片连接切换、动态说明、三语言及账号/设置保留。
- 真实 WebView 六种复制操作已通过系统剪贴板 SHA256 对比：本机双栈地址、设备名称、DNS 名称及双栈地址。探针只记录匹配结果，不记录地址或摘要。
- 主页控制台按钮实际唤起系统浏览器。模拟器 Chrome 首次使用界面由浏览器处理；模块不代替用户登录网页账号。固定官方目标由原生 Intent 回归验证。

所有者随后授权两个公开仓库的专用 CI：`dev` 发布 Pre-release，`main` 发布正式 Release；首次只启动开发分支。CLI 发布后以独立仓库写 deploy key 同步模块源码指针和版本信息，模块 CI 自推 metadata 使用自己的工作流 token，避免递归触发。个人 token 和签名私钥均未上传；临时生成的同步私钥在配置 secret 后删除。CI 只构建与静态检查，不能替代上述模拟器运行验收。

- 新增主页「关于 Shellscaled」入口，只允许原生 helper 的固定项目 GitHub 目标。真实 Android WebView 夹具覆盖点击、Enter 键、忙碌状态、局部失败和跨页状态；原生测试拒绝任何 URL、组件、命令等附加字段。
- 真实 KSU 全流量黑洞 VPN 下，从原有 Android core 更新到 CLI CI 产物成功。普通互联网 TCP 按夹具设计超时，更新检查和下载仍可完成；新运行进程的可执行文件 SHA256 与 CLI 发布摘要相同，状态恢复 Running，身份与设置不变，再次检查为当前版本，事务文件清除，停止夹具后互联网恢复。
- 集成验收定位并修正了 `tailscaled --version` 的真实格式差异：第一行为短版本，后续提供完整源码 SHA 和长版本。现在三项同时精确校验；错误、缺失、重复或冲突绑定均拒绝。初次误拒绝时旧文件未被替换、连接保持，修复后真实更新通过。
- 首次 CLI 与模块 CI 均成功，只发布 Pre-release，模块版本信息自动增至 r5。已发布任务再次手动 rerun 成功且跳过构建与重复发布，版本和标签未改变。


## 一键登录与全局 root 命令

- 38 组原生回归分别在 KSU／4KiB 与 Magisk／16KiB 通过。新增登录覆盖均使用 fake LocalAPI 和内部浏览器 hook；没有退出、替换或重新授权所有者的真实账号。实际 Running 客户端收到陈旧 login 请求后保持同一状态、地址和设置，不启动新的认证。
- Android WebView 24 项通过，覆盖 NeedsLogin 空链接的一键登录、已有链接复制、三语窄屏、忙碌重复点击、失败反馈、草稿保留，以及登录后或等待设备批准时隐藏面板。新中英登录截图为纯合成、空 URL，未生成或展示真实 token。
- 两种管理器都从 UID 2000 的普通 adb shell 验证，交互式 `su` 与 `su -c` 均能直接调用 `tailscale`／`tailscaled`；版本、真实在线 status、受管启动幂等及同一 daemon PID 验证通过。
- Magisk 在其已有工具注入目录中建立两条 owned links，原挂载保持只读，临时私有 alias 完整卸载；KSU 在官方 su PATH 目录中接入。普通非 root shell无法解析私有命令。真实链接移除与重装通过，不修改共享 profile，不覆盖其它程序，不需额外挂载模块。
- 10 组匿名 shell fixture 在两个 root 环境通过，覆盖固定 socket、受管 daemon 命令、冲突与所有权、锁恢复、丢失 marker、挂载清理失败和禁止越过挂载删除私有数据。夹具只操作独立模拟器临时目录，结束清理。
- 同一模拟器已验证 KSU→Magisk→KSU 的 root 环境切换，保留同一账号、设置和更新通道。新 CLI 在服务停止时仍保留入口；禁用与卸载仅撤销可证明归本模块的链接。


## r7 最终发布包验收

- CLI 预览 `android-v1.104.2-dev.1` 发布后自动同步模块；模块 `v1.104.2-r7` 为 Pre-release，`versionCode=110400207`。CI 成功，公开资产 API 摘要、ZIP SHA256、全部 payload 校验、源码指针和 `moduleTreeDirty=false` 均一致。
- 同一份最终 ZIP 分别通过 KernelSU／4KiB 与 Magisk／16KiB 的管理器离线安装及重启。核对新 boot ID、实际安装文件与正在运行的 core 摘要、SELinux enforcing、Running，以及同一身份、设置与更新通道。
- 两种管理器的启动脚本均自动建立命令入口。分别从真实 UID 2000 验证 `su -c` 与交互式 `adb shell` → `su`：可直接调用两个命令、读取真实版本及在线状态，受管启动保持同一 PID。Magisk 原工具挂载保持只读，私有 bind alias 没有残留。
- 最终 helper 对已登录状态的 login RPC 保持幂等，不打开新认证。未登录与设备待批准分支由上述隔离夹具覆盖；没有为了验收而退出所有者账号，也没有重新执行真实账号授权。
- 删除 r4／r5／r6 的旧 Release 记录与资产，保留源码标签；本地仅留 r7 的一组最终产物。移除一次性测试二进制、暂存、重复下载、旧构建缓存和真实界面临时图，回收约 1.14 GiB；卸载两项测试夹具并清理其设备临时文件。保留复用的源码／工具链依赖、必要启动覆盖和当前安装。


## 即时设置与原始命令显示

- 三种语言均显示四条原始命令快捷项；语言卡片位于设置页第一张，移除手动保存按钮和未保存文案。中英设置截图在模拟器中重新生成，仍只使用合成数据。
- 更新后的 Android WebView 夹具 26 项全部通过。新增覆盖三个开关的单字段即时 RPC、忙时重复点击与伪造 change 防重入、失败恢复确认值并重新读取状态、延迟状态响应与外部字段变化，以及三语命令原文／语言首位。既有登录、设备、复制、关于、更新及窄屏布局回归保留。
- 真实 KernelSU WebUI 中点击接受子网路由开关后，原生状态立即出现对应偏好变化，无需保存；再次点击恢复原值。账号地址、其余设置、更新通道及 Running 状态均保持。此次未改动原生 helper、root 接入或网络实现，未重复无关的原生／网络测试。

- 最终 `v1.104.2-r8` Pre-release 已通过公开资产摘要、全部 payload、源码绑定与已测试四个 WebUI 文件的字节一致性校验。由 KSU 管理器安装同一 ZIP 并重启，确认新 boot ID、最终文件、CLI 自动入口、enforcing／4KiB、Running，以及原账号地址、设置和通道保留。清除 r7 的旧 Release 资产与本地产物（保留源码标签），卸载测试 APK 并清理临时构建／截图；仅保留 r8 最终产物。
