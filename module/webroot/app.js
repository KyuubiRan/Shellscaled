/* Implements KernelSU's documented spawn/exec bridge APIs.
 * https://github.com/tiann/KernelSU/tree/main/js
 * No KernelSU SDK code is vendored.
 */
"use strict";

(() => {
  const I18n = window.ShellscaledI18n;
  const t = I18n.t;
  const RPC_PROGRAM = "/data/adb/modules/shellscaled/bin/shellscaled-web";
  const RPC_TIMEOUT_MS = 60000;
  const BINARY_UPDATE_TIMEOUT_MS = 200000;
  const MAX_COMMAND_LENGTH = 2048;
  const MAX_OUTPUT_LENGTH = 100000;
  const MAX_DEVICES = 500;
  const FEEDBACK_TIMEOUT_MS = 3000;
  const SETTING_KEYS = ["acceptRoutes", "shieldsUp", "exitNodeAllowLanAccess"];
  const STATE_TONES = {
    Running: "success", Stopped: "neutral", NeedsLogin: "warning",
    NeedsMachineAuth: "warning", ServiceStopped: "neutral", ServiceError: "warning",
    Starting: "neutral", NoState: "neutral",
  };
  const $ = (id) => document.getElementById(id);
  const ui = {
    main: $("main"), notice: $("notice"), preview: $("preview-notice"),
    card: $("state-card"), title: $("state-title"), description: $("state-description"),
    version: $("version"), service: $("service-status"), freshness: $("freshness"),
    addresses: $("addresses"), connection: $("toggle-connection"), connectionLabel: $("connection-label"),
    settingsHint: $("settings-hint"), exitLan: $("exit-lan"),
    exitLanDescription: $("exit-lan-description"), language: $("language"),
    loginCard: $("login-card"), loginURL: $("login-url"), login: $("login-tailscale"),
    loginLabel: $("login-label"), loginMessage: $("login-message"), copyLogin: $("copy-login"), command: $("command-input"),
    output: $("command-output"), exit: $("command-exit"), run: $("run-command"),
    console: $("open-console"), consoleLabel: $("console-label"), consoleMessage: $("console-message"),
    about: $("open-about"), aboutDescription: $("about-description"), aboutMessage: $("about-message"),
    deviceSearch: $("device-search"), deviceList: $("device-list"), deviceMessage: $("devices-message"),
    deviceSummary: $("devices-summary"), deviceUpdated: $("devices-updated"),
    binaryCurrent: $("binary-current-version"), binaryLatestRow: $("binary-latest-row"),
    binaryLatest: $("binary-latest-version"), binaryAction: $("binary-action"),
    binaryActionLabel: $("binary-action-label"),
    binaryMessage: $("binary-message"),
    binaryChannel: $("binary-channel"),
    exitNodeSelect: $("exit-node-select"), exitNodeRefresh: $("network-refresh"),
    exitNodeEnabled: $("exit-node-enabled"), exitNodePicker: $("exit-node-picker"),
    advertiseRoutes: $("advertise-routes"), advertiseExitNode: $("advertise-exit-node"), advertiseSave: $("advertise-save"),
    networkMessage: $("network-message"), exitNodeSummary: $("exit-node-summary"), exitNodeIpv6: $("exit-node-ipv6"), exitNodeIpv6Takeover: $("exit-node-ipv6-takeover"), magicDNSStatus: $("magicdns-status"), magicDNSEnabled: $("magicdns-enabled"),
    dnsCheck: $("magicdns-check"), dnsCheckLabel: $("magicdns-check-label"), dnsResult: $("magicdns-result"),
    advertiseRoutesError: $("advertise-routes-error"), advertiseMessage: $("advertise-message"),
    advertiseExitDescription: $("advertise-exit-description"),
    taildropPath: $("taildrop-path"), taildropReceive: $("taildrop-receive"),
    taildropReceiveLabel: $("taildrop-receive-label"), taildropMessage: $("taildrop-message"),
    taildropBrowse: $("taildrop-browse"), taildropBrowser: $("taildrop-browser"),
    taildropBrowserCurrent: $("taildrop-browser-current"), taildropBrowserUp: $("taildrop-browser-up"),
    taildropDirectoryList: $("taildrop-directory-list"), taildropChoose: $("taildrop-choose"),
    taildropChooseLabel: $("taildrop-choose-label"),
  };
  let dnsPendingTimer = null;
  const state = {
    available: trustedEnvironment(), busy: false, busyAction: "", refreshAfterBusy: false,
    status: null, settings: null, settingsConfirmed: false, pendingSetting: null, settingsError: null,
    lastUpdated: null, freshness: "waiting", notice: null, output: { kind: "idle" },
    activeTab: "overview", pageActive: true, devices: null, devicesError: null,
    deviceRefreshPending: false, deviceRequestVersion: 0, deviceRenderSignature: null,
    addressSignature: null, consoleError: null,
    aboutError: null, aboutRequestVersion: 0,
    loginError: null, loginOpened: false, loginRequestVersion: 0,
    binary: null, binaryFeedback: "", binaryError: null, binaryErrorKind: "", binaryRequestVersion: 0, queuedBinaryAction: "", queuedBinaryContext: null,
    updateChannel: null, binaryChannelPending: null,
    networkFeedback: "", networkError: null, advertiseFeedback: "", advertiseError: null, dnsResult: "",
    networkDraft: { exitNode: null, routes: null, advertiseExitNode: null },
    networkRequestVersion: 0, exitNodeEnabledDraft: null, exitIpv6Pending: null, magicDNSPending: null,
    exitNodes: null, exitNodesLoading: false, exitNodesError: null, exitNodesRequestVersion: 0,
    taildropPath: "", taildropFeedback: "", taildropError: null, taildropBrowserPath: "", taildropDirectories: [],
    taildropDirectoriesTruncated: false, taildropBrowserBusy: false, taildropBrowserRequestVersion: 0,
    taildropActionRequestVersion: 0,
  };
  let callbackSequence = 0;
  const copyTimers = new Map();
  const copyOperations = new Map();
  let copyEpoch = 0;
  let copySequence = 0;
  let feedbackEpoch = 0;
  const feedbackTimers = new Map();
  const feedbackDefaults = {
    notice: null, networkFeedback: "", advertiseFeedback: "", taildropFeedback: "",
    binaryFeedback: "", loginOpened: false, dnsResult: "",
  };

  function feedbackContext(tab = state.activeTab) {
    return { tab, epoch: feedbackEpoch };
  }

  function clearFeedback(field) {
    if (feedbackTimers.has(field)) clearTimeout(feedbackTimers.get(field));
    feedbackTimers.delete(field);
    state[field] = feedbackDefaults[field];
  }

  function setFeedback(field, value, render, context) {
    if (!state.pageActive || context.tab !== state.activeTab || context.epoch !== feedbackEpoch) return;
    clearFeedback(field);
    state[field] = value;
    if (value) {
      const timer = setTimeout(() => {
        if (feedbackTimers.get(field) !== timer) return;
        feedbackTimers.delete(field);
        state[field] = feedbackDefaults[field];
        render();
      }, FEEDBACK_TIMEOUT_MS);
      feedbackTimers.set(field, timer);
    }
    render();
  }

  function resetFeedback() {
    feedbackEpoch++;
    for (const field of Object.keys(feedbackDefaults)) clearFeedback(field);
    copyEpoch++;
    clearCopyControls();
    document.querySelectorAll(".copy-control").forEach(updateCopyFeedback);
  }

  class UIError extends Error {
    constructor(key, values = {}) {
      super(t(key, values));
      this.key = key;
      this.values = values;
    }
  }

  class NativeError extends Error {}

  function trustedEnvironment() {
    try {
      return window.self === window.top &&
        window.location.origin === "https://mui.kernelsu.org" &&
        (window.location.pathname === "/index.html" || window.location.pathname === "/") &&
        typeof window.ksu !== "undefined" && typeof window.ksu.exec === "function";
    } catch (_) {
      return false;
    }
  }

  function errorView(error) {
    if (error instanceof UIError) return { key: error.key, values: error.values };
    if (error instanceof NativeError) return { raw: error.message, locale: I18n.locale() };
    return { key: "error.unknown" };
  }

  function viewText(view) {
    return view.raw !== undefined ? (view.locale === I18n.locale() ? view.raw : t("error.operation")) : t(view.key, view.values);
  }

  function renderNotice() {
    const notice = state.notice;
    ui.notice.textContent = notice ? viewText(notice) : "";
    ui.notice.dataset.kind = notice ? notice.kind : "info";
    ui.notice.hidden = !notice;
    ui.notice.setAttribute("role", notice && notice.kind === "error" ? "alert" : "status");
  }

  function message(key = "", kind = "info", source = "operation", values = {}, context = feedbackContext()) {
    setFeedback("notice", key ? { key, values, kind, source } : null, renderNotice, context);
  }

  function showError(error, source = "operation", context = feedbackContext()) {
    setFeedback("notice", { ...errorView(error), kind: "error", source }, renderNotice, context);
  }

  function updateCopyFeedback(control) {
    const value = control.dataset.copy || "";
    const kind = control.dataset.copyState;
    const key = kind === "copied" ? "copy.copied" : kind === "failed" ? "copy.failed" :
      control.dataset.copyKind === "login" ? "login.copy" : "copy.action";
    const feedback = control.querySelector(".copy-feedback");
    if (feedback) {
      const label = feedback.querySelector(".copy-feedback-label");
      if (label && label.textContent !== t(key)) label.textContent = t(key);
      // Reserve the widest translated state without changing the value column.
      feedback.dataset.copyLabels = [t(control.dataset.copyKind === "login" ? "login.copy" : "copy.action"),
        t("copy.copied"), t("copy.failed")].join("\n");
    }
    control.setAttribute("aria-busy", control.dataset.copyPending ? "true" : "false");
    control.setAttribute("aria-disabled", control.disabled || control.dataset.copyPending ? "true" : "false");
    control.setAttribute("aria-label", t(kind === "copied" ? "copy.copiedLabel" :
      kind === "failed" ? "copy.failedLabel" : "copy.label", { value }));
  }

  function releaseCopyOperation(control, operation) {
    if (copyOperations.get(control) !== operation) return false;
    copyOperations.delete(control);
    if (copyTimers.has(control)) {
      clearTimeout(copyTimers.get(control));
      copyTimers.delete(control);
    }
    delete control.dataset.copyPending;
    delete control.dataset.copyState;
    control.disabled = false;
    if (control.isConnected) updateCopyFeedback(control);
    return true;
  }

  function invalidateCopyControl(control) {
    copyOperations.delete(control);
    if (copyTimers.has(control)) {
      clearTimeout(copyTimers.get(control));
      copyTimers.delete(control);
    }
    delete control.dataset.copyPending;
    delete control.dataset.copyState;
    control.disabled = false;
  }

  function clearCopyControls(container = document) {
    const controls = new Set(container.querySelectorAll(".copy-control"));
    if (container === document) {
      for (const control of copyOperations.keys()) controls.add(control);
      for (const control of copyTimers.keys()) controls.add(control);
    }
    for (const control of controls) invalidateCopyControl(control);
  }

  function copyIsCurrent(control, operation) {
    const current = copyOperations.get(control);
    return current === operation && current.token === operation.token && operation.epoch === copyEpoch &&
      state.pageActive && control.isConnected && control.dataset.copy === operation.value;
  }

  function createCopyControl(value, kind, className, fieldLabel = "") {
    const control = document.createElement("button");
    control.type = "button";
    control.className = "copy-control " + className;
    control.dataset.copy = value;
    control.dataset.copyKind = kind;
    if (fieldLabel) {
      const label = document.createElement("span");
      label.className = "copy-field-label";
      label.textContent = fieldLabel;
      control.appendChild(label);
    }
    const text = document.createElement("span");
    text.className = "copy-value";
    text.textContent = value;
    const feedback = document.createElement("span");
    feedback.className = "copy-feedback";
    feedback.setAttribute("aria-live", "polite");
    const feedbackLabel = document.createElement("span");
    feedbackLabel.className = "copy-feedback-label";
    feedback.appendChild(feedbackLabel);
    control.append(text, feedback);
    updateCopyFeedback(control);
    return control;
  }

  function fallbackCopy(value, isCurrent) {
    if (!isCurrent()) return false;
    const previousFocus = document.activeElement;
    const selection = window.getSelection();
    const ranges = selection ? Array.from({ length: selection.rangeCount }, (_, i) => selection.getRangeAt(i).cloneRange()) : [];
    const scroll = { x: window.scrollX, y: window.scrollY };
    const buffer = document.createElement("textarea");
    buffer.className = "clipboard-buffer";
    buffer.value = value;
    buffer.readOnly = true;
    buffer.tabIndex = -1;
    buffer.setAttribute("aria-hidden", "true");
    document.body.appendChild(buffer);
    try {
      buffer.focus({ preventScroll: true });
      buffer.select();
      buffer.setSelectionRange(0, value.length);
      if (!isCurrent()) return false;
      return document.execCommand("copy") === true;
    } catch (_) {
      return false;
    } finally {
      buffer.remove();
      if (isCurrent() && previousFocus && previousFocus.isConnected && typeof previousFocus.focus === "function") {
        try { previousFocus.focus({ preventScroll: true }); } catch (_) { /* Keep focus local. */ }
      }
      if (isCurrent()) {
        if (selection) {
          selection.removeAllRanges();
          for (const range of ranges) selection.addRange(range);
        }
        if (window.scrollX !== scroll.x || window.scrollY !== scroll.y) window.scrollTo(scroll.x, scroll.y);
      }
    }
  }

  async function copyText(value, isCurrent) {
    if (!isCurrent()) return false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(value);
        return isCurrent();
      }
    } catch (_) {
      // Some WebViews deny the async API while still supporting DOM selection.
    }
    if (!isCurrent()) return false;
    return fallbackCopy(value, isCurrent);
  }

  async function copyFromControl(control) {
    if (!state.pageActive || control.disabled || !control.dataset.copy || control.dataset.copyPending) return;
    if (copyTimers.has(control)) {
      clearTimeout(copyTimers.get(control));
      copyTimers.delete(control);
    }
    const operation = { value: control.dataset.copy, epoch: copyEpoch, token: ++copySequence };
    copyOperations.set(control, operation);
    delete control.dataset.copyState;
    control.dataset.copyPending = "true";
    // Guard repeated activation without disabling and blurring the focused button.
    updateCopyFeedback(control);
    const copied = await copyText(operation.value, () => copyIsCurrent(control, operation));
    if (!copyIsCurrent(control, operation)) {
      releaseCopyOperation(control, operation);
      return;
    }
    delete control.dataset.copyPending;
    control.disabled = false;
    control.dataset.copyState = copied ? "copied" : "failed";
    updateCopyFeedback(control);
    copyTimers.set(control, setTimeout(() => {
      if (!copyIsCurrent(control, operation)) {
        releaseCopyOperation(control, operation);
        return;
      }
      releaseCopyOperation(control, operation);
    }, copied ? 1800 : 2600));
  }

  function renderConsoleMessage() {
    ui.consoleMessage.textContent = state.consoleError ? viewText(state.consoleError) : "";
    ui.consoleMessage.dataset.kind = "error";
    ui.consoleMessage.hidden = !state.consoleError;
  }

  async function openConsole() {
    if (state.busy || !state.available || !state.pageActive) return;
    state.busy = true;
    state.busyAction = "console";
    state.consoleError = null;
    renderConsoleMessage();
    updateControls();
    try {
      requireSuccess(await rpc({ action: "console" }));
    } catch (error) {
      if (state.pageActive) {
        state.consoleError = errorView(error);
        renderConsoleMessage();
      }
    } finally {
      finishBusy();
    }
  }

  function renderAbout() {
    const opening = state.busyAction === "about";
    ui.aboutDescription.textContent = t(opening ? "about.opening" : "about.description");
    ui.about.classList.toggle("is-working", opening);
    ui.about.setAttribute("aria-busy", opening ? "true" : "false");
    ui.aboutMessage.textContent = state.aboutError ? t("about.failed") + " " + viewText(state.aboutError) : "";
    ui.aboutMessage.hidden = !state.aboutError;
    ui.aboutMessage.dataset.kind = "error";
  }

  async function openAbout() {
    if (state.busy || !state.available || !state.pageActive) return;
    state.busy = true;
    state.busyAction = "about";
    state.aboutError = null;
    const version = ++state.aboutRequestVersion;
    updateControls();
    try {
      requireSuccess(await rpc({ action: "about" }));
    } catch (error) {
      if (state.pageActive && version === state.aboutRequestVersion) state.aboutError = errorView(error);
    } finally {
      finishBusy();
    }
  }

  async function startLogin() {
    const feedback = feedbackContext("overview");
    if (state.busy || !state.available || !state.pageActive || !state.status || state.status.state !== "NeedsLogin") return;
    state.busy = true;
    state.busyAction = "login";
    state.loginError = null;
    clearFeedback("loginOpened");
    const version = ++state.loginRequestVersion;
    updateControls();
    try {
      const result = requireSuccess(await rpc({ action: "login" }));
      if (!state.pageActive || version !== state.loginRequestVersion) return;
      setFeedback("loginOpened", true, renderLogin, feedback);
      if (typeof result.state === "string") renderStatus(result);
      try {
        const status = requireSuccess(await rpc({ action: "status" }));
        if (state.pageActive && version === state.loginRequestVersion) renderStatus(status);
      } catch (_) {
        if (state.pageActive && version === state.loginRequestVersion) markFreshness("verify");
      }
    } catch (error) {
      if (state.pageActive && version === state.loginRequestVersion) state.loginError = errorView(error);
    } finally {
      finishBusy();
    }
  }

  function boundedString(value, maximum = 1024) {
    return typeof value === "string" ? value.slice(0, maximum) : "";
  }

  function normalizeDevices(result) {
    if (!Array.isArray(result.devices)) throw new UIError("error.response");
    const items = result.devices.slice(0, MAX_DEVICES).filter((device) =>
      device && typeof device === "object" && !Array.isArray(device)).map((device, index) => ({
      id: boundedString(typeof device.id === "number" ? String(device.id) : device.id, 256) || "device-" + index,
      name: boundedString(device.name),
      dnsName: boundedString(device.dnsName),
      ips: Array.isArray(device.ips) ? [...new Set(device.ips.filter((ip) => typeof ip === "string" && ip.length <= 80))].slice(0, 8) : [],
      online: device.online === true,
      self: device.self === true,
      exitNode: device.exitNode === true,
      exitNodeOption: device.exitNodeOption === true,
      os: boundedString(device.os, 200),
      lastSeen: typeof device.lastSeen === "number" ? device.lastSeen : boundedString(device.lastSeen, 100),
    }));
    return { items, truncated: result.truncated === true || result.devices.length > MAX_DEVICES, updated: new Date() };
  }

  function deviceLastSeen(value) {
    if (!value) return "";
    const timestamp = typeof value === "number" && value < 1000000000000 ? value * 1000 : value;
    const date = new Date(timestamp);
    if (!Number.isFinite(date.getTime()) || date.getTime() <= 0) return "";
    return new Intl.DateTimeFormat(I18n.locale(), { dateStyle: "medium", timeStyle: "short" }).format(date);
  }

  function createDeviceCard(device) {
    const card = document.createElement("article");
    card.className = "card device-card";
    card.dataset.deviceId = device.id;
    card.setAttribute("role", "listitem");
    const header = document.createElement("div");
    header.className = "device-card-header";
    if (device.name) header.appendChild(createCopyControl(device.name, "name", "device-name"));
    else {
      const title = document.createElement("h3");
      title.textContent = device.dnsName || t("devices.unnamed");
      header.appendChild(title);
    }
    const badges = document.createElement("div");
    badges.className = "device-badges";
    const status = document.createElement("span");
    status.className = "badge device-status";
    status.dataset.online = String(device.online);
    status.textContent = t(device.online ? "devices.online" : "devices.offline");
    badges.appendChild(status);
    if (device.self) {
      const self = document.createElement("span");
      self.className = "badge device-self";
      self.textContent = t("devices.self");
      badges.appendChild(self);
    }
    if (device.exitNodeOption) {
      const role = document.createElement("span");
      role.className = "badge device-role";
      role.textContent = t(device.exitNode ? "network.active" : "network.exitNode");
      badges.appendChild(role);
    }
    if (device.os) {
      const os = document.createElement("span");
      os.className = "device-os";
      os.textContent = device.os;
      badges.appendChild(os);
    }
    header.appendChild(badges);
    card.appendChild(header);
    const fields = document.createElement("div");
    fields.className = "device-fields";
    if (device.dnsName) fields.appendChild(createCopyControl(device.dnsName, "dns", "device-field", t("devices.dns")));
    for (const ip of device.ips) {
      const kind = ip.includes(":") ? "ipv6" : "ipv4";
      fields.appendChild(createCopyControl(ip, kind, "device-field", t("devices." + kind)));
    }
    if (!device.ips.length && !device.dnsName) {
      const empty = document.createElement("p");
      empty.className = "empty-copy";
      empty.textContent = t("devices.noAddresses");
      fields.appendChild(empty);
    }
    card.appendChild(fields);
    const seen = !device.online && deviceLastSeen(device.lastSeen);
    if (seen) {
      const lastSeen = document.createElement("p");
      lastSeen.className = "device-last-seen";
      lastSeen.textContent = t("devices.lastSeen", { time: seen });
      card.appendChild(lastSeen);
    }
    return card;
  }

  function renderDevices() {
    const devices = state.devices;
    const query = ui.deviceSearch.value.trim().toLocaleLowerCase(I18n.locale());
    const loading = state.busyAction === "devices" || (state.deviceRefreshPending && state.activeTab === "devices");
    const items = devices ? devices.items.filter((device) => !query ||
      [device.name, device.dnsName, ...device.ips].some((value) => value.toLocaleLowerCase(I18n.locale()).includes(query))) : [];
    items.sort((left, right) => Number(right.self) - Number(left.self) || Number(right.online) - Number(left.online) ||
      (left.name || left.dnsName).localeCompare(right.name || right.dnsName, I18n.locale()));
    const number = (value) => new Intl.NumberFormat(I18n.locale()).format(value);
    ui.deviceSummary.textContent = devices ? t(query ? "devices.filteredSummary" : "devices.summary", {
      count: number(items.length), total: number(devices.items.length),
      online: number(devices.items.filter((device) => device.online).length),
    }) : "";
    ui.deviceUpdated.textContent = devices ? t("freshness.updated", {
      time: new Intl.DateTimeFormat(I18n.locale(), { hour: "2-digit", minute: "2-digit" }).format(devices.updated),
    }) : "";
    const messages = [];
    let kind = "info";
    if (loading) messages.push(t("devices.loading"));
    else if (state.devicesError) {
      messages.push(t("devices.loadFailed"), viewText(state.devicesError));
      if (devices) messages.push(t("devices.previousData"));
      kind = "error";
    } else if (!devices) messages.push(t("devices.notLoaded"));
    else if (!devices.items.length) messages.push(t("devices.empty"));
    else if (!items.length) messages.push(t("devices.noResults"));
    if (devices && devices.truncated) {
      messages.push(t("devices.truncated"));
      if (kind !== "error") kind = "warning";
    }
    ui.deviceMessage.textContent = messages.join(" ");
    ui.deviceMessage.hidden = messages.length === 0;
    ui.deviceMessage.dataset.kind = kind;
    ui.deviceMessage.setAttribute("role", kind === "error" ? "alert" : "status");
    const signature = I18n.locale() + "\n" + query + "\n" + JSON.stringify(items);
    if (signature !== state.deviceRenderSignature) {
      clearCopyControls(ui.deviceList);
      ui.deviceList.replaceChildren();
      for (const device of items) ui.deviceList.appendChild(createDeviceCard(device));
      state.deviceRenderSignature = signature;
    }
  }

  function exitNodeCandidates() {
    return state.exitNodes ? state.exitNodes.items.filter((device) => device.exitNodeOption && !device.self) : [];
  }

  function currentExitNode() {
    return state.status && typeof state.status.exitNodeTarget === "string" ? state.status.exitNodeTarget : "";
  }

  function validateRoutes(text) {
    const routes = text.split(",").map((route) => route.trim()).filter(Boolean);
    if (routes.length > 16) return "network.routesTooMany";
    if (text.length > 1024 || routes.some((route) => !/^[0-9a-fA-F:.]+\/\d{1,3}$/.test(route) || /\/0+$/.test(route))) return "network.routesInvalid";
    return "";
  }

  function setLocalMessage(element, text, kind) {
    element.textContent = text;
    element.hidden = !text;
    element.dataset.kind = kind;
    element.setAttribute("role", kind === "error" ? "alert" : "status");
  }

  function renderNetwork() {
    if (!ui.exitNodeSelect) return;
    const current = currentExitNode();
    const candidates = exitNodeCandidates();
    const signature = I18n.locale() + "\n" + current + "\n" + JSON.stringify(candidates.map((device) => [device.id, device.name, device.dnsName, device.online, device.exitNode]));
    if (ui.exitNodeSelect.dataset.signature !== signature) {
      ui.exitNodeSelect.replaceChildren();
      const none = document.createElement("option");
      none.value = "";
      none.textContent = t("network.exitNodePlaceholder");
      none.disabled = true;
      ui.exitNodeSelect.appendChild(none);
      for (const device of candidates) {
        const option = document.createElement("option");
        const active = device.id === current || device.exitNode;
        option.value = device.id;
        option.textContent = (device.name || device.dnsName || device.id) +
          (active ? " · " + t("network.active") : "") + (device.online ? "" : " · " + t("network.offline"));
        option.disabled = !device.online && device.id !== current;
        ui.exitNodeSelect.appendChild(option);
      }
      if (current && ![...ui.exitNodeSelect.options].some((option) => option.value === current)) {
        const option = document.createElement("option");
        option.value = current;
        option.textContent = current + " · " + t("network.active");
        ui.exitNodeSelect.appendChild(option);
      }
      ui.exitNodeSelect.dataset.signature = signature;
    }
    const matching = [...ui.exitNodeSelect.options].find((option) => option.value === current);
    const draftTarget = state.networkDraft.exitNode;
    ui.exitNodeSelect.value = draftTarget !== null ? draftTarget : (matching ? current : "");
    const enabled = state.exitNodeEnabledDraft !== null ? state.exitNodeEnabledDraft : Boolean(state.status?.exitNodeConfigured);
    ui.exitNodeEnabled.checked = enabled;
    ui.exitNodePicker.hidden = !enabled;
    const exitPending = state.busyAction === "exit-node";
    const row = ui.exitNodeEnabled.closest(".setting-row");
    row.dataset.pending = String(exitPending);
    row.setAttribute("aria-busy", String(exitPending));
    ui.exitNodeEnabled.classList.toggle("is-pending", exitPending);
    ui.exitNodeSelect.classList.toggle("is-pending", exitPending);

    const activeNode = candidates.find((device) => device.id === current || device.ips.includes(current));
    const name = (activeNode && (activeNode.name || activeNode.dnsName)) || current;
    const summary = !state.status ? ["network.waiting", "muted"] :
      state.status.exitNodeConfigured !== true ? ["network.summaryNone", "muted"] :
        state.status.state !== "Running" ? ["network.summaryPending", "muted"] :
        state.status.exitNodeOnline === false ? ["network.summaryOffline", "warning"] : ["network.summaryActive", "info"];
    ui.exitNodeSummary.textContent = t(summary[0], { name });
    ui.exitNodeSummary.dataset.kind = summary[1];

    const dns = state.status && state.status.magicDNS;
    const mode = dns && dns.running === true && typeof dns.mode === "string" ? dns.mode : "off";
    const suffix = dns && Array.isArray(dns.suffixes) && typeof dns.suffixes[0] === "string" ? dns.suffixes[0] : "";
    // A stale state file means the proxy stopped while its rules may remain.
    const stale = dns && dns.running !== true && typeof dns.mode === "string" && dns.mode !== "off";
    const running = state.status && state.status.state === "Running";
    // The proxy has not caught up with a connect or exit-node change yet.
    const pending = state.busyAction === "magicdns" || (running && dns && dns.pending === true);
    const applyFailed = state.busyAction !== "magicdns" && dns && dns.applyFailed === true;
    if (pending && !dnsPendingTimer) dnsPendingTimer = setTimeout(() => { dnsPendingTimer = null; refresh(false); }, 2000);
    if (!pending && dnsPendingTimer) { clearTimeout(dnsPendingTimer); dnsPendingTimer = null; }
    const dnsLine = applyFailed ? ["network.dnsApplyFailed", "warning"] :
      pending ? ["network.dnsPending", "muted"] :
      stale ? ["network.dnsRulesFailed", "warning"] :
      mode === "off" && dns && dns.noString === true ? ["network.dnsNoString", "warning"] :
      mode === "off" ? ["network.dnsInactive", "info"] :
      dns.privateDns === "hostname" ? ["network.dnsPrivateHostname", "warning"] :
      dns.rules === false || dns.rules6 === false ? ["network.dnsRulesFailed", "warning"] :
      dns.ipv6Fallback === true ? ["network.dnsIPv4Fallback", "warning"] :
      state.status.exitNodeConfigured === true && !mode.startsWith("exit") ? ["network.dnsNotViaExit", "warning"] :
      mode === "exit-passthrough" ? ["network.dnsExitPassthrough", "warning"] :
      mode.startsWith("exit") ? ["network.dnsViaExit", "info"] :
      [suffix ? "network.dnsActive" : "network.dnsActiveNoSuffix", "info"];
    const dnsHint = dnsLine[1] === "info" && mode !== "off" && dns.privateDns === "opportunistic" ? (I18n.locale() === "en" ? " " : "") + t("network.dnsPrivateAuto") : "";
    const dnsOn = magicDNSOn();
    ui.magicDNSEnabled.checked = dnsOn;
    const dnsRow = ui.magicDNSEnabled.closest(".setting-row");
    dnsRow.dataset.pending = pending ? "true" : "false";
    dnsRow.setAttribute("aria-busy", pending ? "true" : "false");
    // Off by default: nothing is redirected. Say so only when an exit node is
    // in use, since ordinary DNS then stays on the current network.
    const dnsOffLine = !dnsOn && !stale && state.status && state.status.exitNodeConfigured === true ? t("network.dnsOffExit") : "";
    const showApplyState = dnsOn || stale || pending || applyFailed;
    setLocalMessage(ui.magicDNSStatus, !running ? "" : showApplyState ? t(dnsLine[0], { suffix }) + dnsHint : dnsOffLine, showApplyState ? dnsLine[1] : "warning");
    const checking = state.busyAction === "magicdns-check";
    const ready = running && dnsOn && state.freshness === "updated" && !pending && !applyFailed &&
      mode !== "off" && dns.enabled === true && dns.rules === true;
    ui.dnsCheck.hidden = !dnsOn || !running;
    ui.dnsCheck.disabled = !ready || !state.available || !state.pageActive || state.busy;
    ui.dnsCheck.classList.toggle("is-working", checking);
    ui.dnsCheck.setAttribute("aria-busy", String(checking));
    ui.dnsCheckLabel.textContent = t(checking ? "network.dnsChecking" : "network.dnsCheck");
    if (!ready) clearFeedback("dnsResult");
    setLocalMessage(ui.dnsResult, state.dnsResult ? t("network.dnsCheck." + state.dnsResult) : "",
      state.dnsResult === "passed" ? "success" : "warning");

    const text = state.networkError ? t("network.failed") + " " + viewText(state.networkError) :
      state.busyAction === "exit-node" ? t("network.applying") :
      state.busyAction === "exit-ipv6" ? t("network.ipv6Applying") :
      state.busyAction === "magicdns" ? t("network.magicDNSApplying") :
      state.exitNodesLoading && !state.exitNodes ? t("network.loading") :
      state.exitNodesError ? t("network.loadFailed") + " " + viewText(state.exitNodesError) :
      state.networkFeedback === "saved" ? t("network.saved") :
      state.exitNodes && candidates.length === 0 ? t("network.empty") :
      candidates.length > 0 && !candidates.some((device) => device.online) ? t("network.allOffline") : "";
    const exitError = state.networkError || (state.busyAction !== "exit-node" && state.exitNodesError);
    setLocalMessage(ui.networkMessage, text, exitError ? "error" : "info");
    const takeover = exitIpv6Takeover();
    ui.exitNodeIpv6Takeover.checked = takeover;
    // On is the default, as in the official app. Off keeps IPv6 on the current
    // network; a tunnelled ::/0 while off means the daemon cannot apply it (an
    // older daemon). On without a tunnelled ::/0 means the daemon skipped IPv6.
    const ipv6Line = !(state.status && state.status.exitNodeConfigured === true) ? ["", "info"] :
      !takeover && state.status.exitNodeIPv6 === true ? ["network.ipv6Unsupported", "warning"] :
      !takeover ? ["network.ipv6Physical", "info"] :
      state.status.exitNodeIPv6 === false ? ["network.ipv6Bypass", "warning"] : ["", "info"];
    setLocalMessage(ui.exitNodeIpv6, ipv6Line[0] ? t(ipv6Line[0]) : "", ipv6Line[1]);
    ui.exitNodeRefresh.setAttribute("aria-label", t(state.exitNodesError ? "network.retry" : "network.refresh"));
    ui.exitNodeRefresh.setAttribute("aria-busy", String(state.exitNodesLoading));

    if (state.status) {
      ui.advertiseExitNode.checked = state.networkDraft.advertiseExitNode !== null ? state.networkDraft.advertiseExitNode : state.status.advertiseExitNode === true;
      if (state.networkDraft.routes === null && !ui.advertiseRoutes.matches(":focus")) ui.advertiseRoutes.value = Array.isArray(state.status.advertiseRoutes) ? state.status.advertiseRoutes.join(",") : "";
      if (state.networkDraft.routes !== null) ui.advertiseRoutes.value = state.networkDraft.routes;
    }
    const routesError = state.networkDraft.routes !== null ? validateRoutes(ui.advertiseRoutes.value) : "";
    ui.advertiseRoutes.setAttribute("aria-invalid", String(Boolean(routesError)));
    setLocalMessage(ui.advertiseRoutesError, routesError ? t(routesError) : "", "error");
    setLocalMessage(ui.advertiseMessage, state.advertiseError ? t("network.advertiseFailed") + " " + viewText(state.advertiseError) :
      state.advertiseFeedback === "saved" ? t("network.advertiseSaved") : "", state.advertiseError ? "error" : "info");
    ui.advertiseExitDescription.textContent = t(exitAdvertisementBlocked() ? "network.exitAdvertisementBlocked" : "network.exitAdvertisementDescription");
  }

  function magicDNSOn() {
    return state.magicDNSPending !== null ? state.magicDNSPending : Boolean(state.status && state.status.magicDNSEnabled === true);
  }

  async function checkMagicDNS() {
    if (state.activeTab !== "settings" || ui.dnsCheck.disabled || ui.dnsCheck.hidden || state.busy) return;
    const feedback = feedbackContext("settings");
    clearFeedback("dnsResult");
    state.busy = true;
    state.busyAction = "magicdns-check";
    updateControls();
    try {
      const result = requireSuccess(await rpc({ action: "magicdns-check" })).magicDNSCheck;
      if (!["passed", "inactive", "unavailable", "internal", "system", "mismatch", "timeout"].includes(result)) {
        throw new UIError("error.response");
      }
      if (feedback.epoch !== feedbackEpoch) return;
      state.dnsResult = result;
      if (result === "inactive") state.refreshAfterBusy = true;
    } catch (_) {
      if (feedback.epoch === feedbackEpoch) state.dnsResult = "failed";
    } finally {
      finishBusy();
    }
  }

  async function applyMagicDNS(enabled) {
    if (state.busy || !state.available || !state.pageActive || !state.status || enabled === magicDNSOn()) {
      updateControls();
      return;
    }
    const version = ++state.networkRequestVersion;
    state.busy = true;
    state.busyAction = "magicdns";
    state.magicDNSPending = enabled;
    state.networkError = null;
    clearFeedback("networkFeedback");
    updateControls();
    try {
      const result = requireSuccess(await rpc({ action: "magicdns", magicDNSEnabled: enabled }));
      if (!state.pageActive || version !== state.networkRequestVersion) return;
      state.magicDNSPending = null;
      renderStatus(typeof result.state === "string" ? result : requireSuccess(await rpc({ action: "status" })));
    } catch (error) {
      if (state.pageActive && version === state.networkRequestVersion) {
        state.networkError = errorView(error);
        state.refreshAfterBusy = true;
        markFreshness("verify");
      }
    } finally {
      state.magicDNSPending = null;
      finishBusy();
    }
  }

  function exitIpv6Takeover() {
    return state.exitIpv6Pending !== null ? state.exitIpv6Pending : Boolean(state.status && state.status.exitNodeIPv6Takeover === true);
  }

  async function applyExitIpv6(enabled) {
    if (state.busy || !state.available || !state.pageActive || !state.status || enabled === exitIpv6Takeover()) {
      updateControls();
      return;
    }
    const version = ++state.networkRequestVersion;
    state.busy = true;
    state.busyAction = "exit-ipv6";
    state.exitIpv6Pending = enabled;
    state.networkError = null;
    clearFeedback("networkFeedback");
    updateControls();
    try {
      const result = requireSuccess(await rpc({ action: "exit-node-ipv6", exitNodeIPv6: enabled }));
      const status = typeof result.state === "string" ? result : requireSuccess(await rpc({ action: "status" }));
      if (!state.pageActive || version !== state.networkRequestVersion) return;
      state.exitIpv6Pending = null;
      renderStatus(status);
    } catch (error) {
      if (state.pageActive && version === state.networkRequestVersion) {
        state.networkError = errorView(error);
        // The switch file may be saved even when applying failed; re-read it.
        state.refreshAfterBusy = true;
        markFreshness("verify");
      }
    } finally {
      state.exitIpv6Pending = null;
      finishBusy();
    }
  }

  function exitAdvertisementBlocked() {
    return Boolean(state.status && state.status.exitNodeConfigured === true && state.status.advertiseExitNode !== true);
  }

  async function loadExitNodes() {
    if (!state.available || !state.pageActive || state.exitNodesLoading) return;
    const version = ++state.exitNodesRequestVersion;
    state.exitNodesLoading = true;
    state.exitNodesError = null;
    updateControls();
    try {
      const result = requireSuccess(await rpc({ action: "exit-nodes" }));
      if (version !== state.exitNodesRequestVersion || !state.pageActive) return;
      state.exitNodes = normalizeDevices(result);
    } catch (error) {
      if (version === state.exitNodesRequestVersion && state.pageActive) state.exitNodesError = errorView(error);
    } finally {
      if (version === state.exitNodesRequestVersion) {
        state.exitNodesLoading = false;
        updateControls();
      }
    }
  }

  async function loadDevices() {
    if (!state.available || !state.pageActive) return;
    if (state.busyAction === "devices") return;
    if (state.busy) {
      state.deviceRefreshPending = true;
      renderDevices();
      return;
    }
    state.deviceRefreshPending = false;
    state.busy = true;
    state.busyAction = "devices";
    state.devicesError = null;
    const version = ++state.deviceRequestVersion;
    renderDevices();
    updateControls();
    try {
      const result = requireSuccess(await rpc({ action: "devices" }));
      if (version !== state.deviceRequestVersion || !state.pageActive) return;
      state.devices = normalizeDevices(result);
      renderNetwork();
    } catch (error) {
      if (version === state.deviceRequestVersion && state.pageActive) state.devicesError = errorView(error);
    } finally {
      if (state.pageActive) renderDevices();
      finishBusy();
    }
  }

  async function applyExitNode(target) {
    const feedback = feedbackContext("settings");
    if (state.busy || !state.available || !state.pageActive || (target !== "" && !state.settingsConfirmed)) return;
    state.networkDraft.exitNode = target;
    const submittedDraft = state.networkDraft.exitNode;
    const version = ++state.networkRequestVersion;
    state.busy = true;
    state.busyAction = "exit-node";
    state.networkError = null;
    clearFeedback("networkFeedback");
    updateControls();
    try {
      const result = requireSuccess(await rpc({ action: "exit-node", exitNode: target }));
      const status = typeof result.state === "string" ? result : requireSuccess(await rpc({ action: "status" }));
      if (!state.pageActive || version !== state.networkRequestVersion) return;
      if (state.networkDraft.exitNode === submittedDraft) state.networkDraft.exitNode = null;
      state.exitNodeEnabledDraft = null;
      renderStatus(status);
      setFeedback("networkFeedback", "saved", renderNetwork, feedback);
      state.exitNodesLoading = false;
      loadExitNodes();
    } catch (error) {
      if (state.pageActive && version === state.networkRequestVersion) {
        state.networkError = errorView(error);
        state.networkDraft.exitNode = null;
        state.exitNodeEnabledDraft = null;
        state.refreshAfterBusy = true;
        markFreshness("verify");
      }
    } finally {
      finishBusy();
    }
  }

  async function saveAdvertisement() {
    const feedback = feedbackContext("settings");
    if (state.busy || !state.available || !state.pageActive || !state.settingsConfirmed) return;
    const draft = { ...state.networkDraft };
    if (draft.routes === null && draft.advertiseExitNode === null) return;
    if (draft.routes !== null && validateRoutes(draft.routes)) {
      updateControls();
      return;
    }
    const payload = { action: "advertise" };
    if (draft.routes !== null) payload.advertiseRoutes = draft.routes.trim();
    if (draft.advertiseExitNode !== null) payload.advertiseExitNode = draft.advertiseExitNode;
    const version = ++state.networkRequestVersion;
    state.busy = true;
    state.busyAction = "advertise";
    state.advertiseError = null;
    clearFeedback("advertiseFeedback");
    updateControls();
    try {
      const result = requireSuccess(await rpc(payload));
      const status = typeof result.state === "string" ? result : requireSuccess(await rpc({ action: "status" }));
      if (!state.pageActive || version !== state.networkRequestVersion) return;
      for (const field of ["routes", "advertiseExitNode"]) {
        if (state.networkDraft[field] === draft[field]) state.networkDraft[field] = null;
      }
      renderStatus(status);
      setFeedback("advertiseFeedback", "saved", renderNetwork, feedback);
    } catch (error) {
      if (state.pageActive && version === state.networkRequestVersion) {
        state.advertiseError = errorView(error);
        state.refreshAfterBusy = true;
        markFreshness("verify");
      }
    } finally {
      finishBusy();
    }
  }

  function validUpdateChannel(channel) {
    return channel === "stable" || channel === "preview";
  }

  function syncUpdateChannel(channel) {
    if (!validUpdateChannel(channel)) return;
    if (state.updateChannel !== channel) {
      state.updateChannel = channel;
      state.binary = null;
      clearFeedback("binaryFeedback");
      state.binaryError = null;
      state.binaryErrorKind = "";
    }
  }

  function normalizeBinary(result) {
    const binary = result.binary;
    if (!binary || typeof binary !== "object" || Array.isArray(binary) ||
      ["updateAvailable", "checked", "supported"].some((key) => typeof binary[key] !== "boolean")) {
      throw new UIError("error.response");
    }
    if (binary.channel !== undefined && !validUpdateChannel(binary.channel)) throw new UIError("error.response");
    return {
      currentVersion: boundedString(binary.currentVersion, 80),
      latestVersion: boundedString(binary.latestVersion, 80),
      updateAvailable: binary.updateAvailable,
      checked: binary.checked,
      supported: binary.supported,
      channel: binary.channel || state.updateChannel,
    };
  }

  function binaryUpdateAvailable() {
    return state.binary && state.binary.checked && state.binary.supported && state.binary.updateAvailable &&
      (!state.binary.channel || state.binary.channel === state.updateChannel);
  }

  function renderBinary() {
    const binary = state.binary;
    const current = (binary && binary.currentVersion) || (state.status && state.status.version);
    const latest = binary && binary.latestVersion;
    ui.binaryCurrent.textContent = typeof current === "string" && current ? "v" + current.replace(/^v/, "") : "—";
    ui.binaryLatest.textContent = latest ? "v" + latest.replace(/^v/, "") : "—";
    ui.binaryLatestRow.hidden = !latest;
    ui.binaryChannel.value = state.binaryChannelPending || state.updateChannel || "";
    ui.binaryChannel.disabled = !state.available || state.busy || !state.updateChannel;
    const checking = state.busyAction === "binary-check" || state.queuedBinaryAction === "binary-check";
    const updating = state.busyAction === "binary-update" || state.queuedBinaryAction === "binary-update";
    const savingChannel = state.busyAction === "binary-channel";
    ui.binaryAction.disabled = !state.available || !state.pageActive || Boolean(state.queuedBinaryAction) ||
      (state.busy && state.busyAction !== "status");
    ui.binaryActionLabel.textContent = t(updating ? "binary.updating" : checking ? "binary.checking" :
      binaryUpdateAvailable() ? "binary.update" : "binary.check");
    ui.binaryAction.classList.toggle("is-working", checking || updating);
    ui.binaryAction.setAttribute("aria-busy", checking || updating ? "true" : "false");
    let text = "";
    let kind = "info";
    if (savingChannel) text = t("binary.channelSaving");
    else if (checking) text = t("binary.checking");
    else if (updating) text = t("binary.busy");
    else if (state.binaryError) {
      text = t(state.binaryErrorKind === "channel" ? "binary.channelFailed" :
        state.binaryErrorKind === "update" ? "binary.updateFailed" : "binary.checkFailed") + " " + viewText(state.binaryError);
      kind = "error";
    } else if (state.binaryFeedback === "updated") text = t("binary.completed");
    else if (state.binaryFeedback === "channelSaved") text = t("binary.channelSaved");
    else if (state.binaryFeedback === "checked" && binary && binary.checked) {
      if (!binary.supported) {
        text = t("binary.unsupported");
        kind = "warning";
      } else text = t(binary.updateAvailable ? "binary.available" : "binary.currentStatus");
    } else if (state.binaryFeedback === "checked") text = t("binary.notChecked");
    ui.binaryMessage.textContent = text;
    ui.binaryMessage.hidden = !text;
    ui.binaryMessage.dataset.kind = kind;
    ui.binaryMessage.setAttribute("role", kind === "error" ? "alert" : "status");
  }

  async function setBinaryChannel(channel) {
    const feedback = feedbackContext("settings");
    if (state.busy || !state.available || !state.pageActive || !validUpdateChannel(channel) || !state.updateChannel) {
      ui.binaryChannel.value = state.updateChannel || "";
      return;
    }
    if (channel === state.updateChannel) return;
    state.busy = true;
    state.busyAction = "binary-channel";
    state.binaryChannelPending = channel;
    state.binary = null;
    clearFeedback("binaryFeedback");
    state.binaryError = null;
    state.binaryErrorKind = "";
    const version = ++state.binaryRequestVersion;
    updateControls();
    try {
      const result = requireSuccess(await rpc({ action: "binary-channel", channel }));
      if (!state.pageActive || version !== state.binaryRequestVersion) return;
      if (result.updateChannel !== channel) throw new UIError("error.response");
      syncUpdateChannel(result.updateChannel);
      setFeedback("binaryFeedback", "channelSaved", renderBinary, feedback);
    } catch (error) {
      if (state.pageActive && version === state.binaryRequestVersion) {
        state.binaryError = errorView(error);
        state.binaryErrorKind = "channel";
      }
    } finally {
      if (version === state.binaryRequestVersion) state.binaryChannelPending = null;
      finishBusy();
    }
  }

  async function runBinaryAction(action, feedback = feedbackContext("settings")) {
    if (!state.available || !state.pageActive || state.queuedBinaryAction) return;
    if (state.busy) {
      if (state.busyAction === "status") {
        state.queuedBinaryAction = action;
        state.queuedBinaryContext = feedback;
        state.binaryError = null;
        state.binaryErrorKind = "";
        renderBinary();
      }
      return;
    }
    if (action === "binary-update" && !binaryUpdateAvailable()) return;
    state.busy = true;
    state.busyAction = action;
    state.binaryError = null;
    state.binaryErrorKind = "";
    clearFeedback("binaryFeedback");
    const started = performance.now();
    const version = ++state.binaryRequestVersion;
    updateControls();
    try {
      const result = requireSuccess(await rpc({ action }));
      if (!state.pageActive || version !== state.binaryRequestVersion) return;
      const binary = normalizeBinary(result);
      syncUpdateChannel(binary.channel);
      state.binary = binary;
      setFeedback("binaryFeedback", action === "binary-update" ? "updated" : "checked", renderBinary, feedback);
      if (action === "binary-update") {
        try {
          const status = requireSuccess(await rpc({ action: "status" }));
          if (state.pageActive && version === state.binaryRequestVersion) renderStatus(status);
        } catch (_) {
          if (state.pageActive) markFreshness("verify");
        }
      }
    } catch (error) {
      if (state.pageActive && version === state.binaryRequestVersion) {
        state.binaryError = errorView(error);
        state.binaryErrorKind = action === "binary-update" ? "update" : "check";
      }
    } finally {
      const remaining = 220 - (performance.now() - started);
      if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
      finishBusy();
    }
  }

  function updateControls() {
    const disabled = !state.available || state.busy || !state.pageActive;
    // Temporary serialization must not fade the page on every RPC or poll.
    document.querySelectorAll("[data-requires-bridge], #language, #copy-login").forEach((control) => {
      if (!state.busy) control.classList.remove("is-pending");
      else if (!control.disabled) control.classList.add("is-pending");
    });
    document.querySelectorAll("[data-requires-bridge]").forEach((control) => {
      control.disabled = disabled;
    });
    const current = state.status && state.status.state;
    const connected = current === "Running";
    const connecting = state.busyAction === "up" || current === "Starting";
    ui.connection.disabled = disabled || !state.status;
    ui.connection.classList.toggle("primary", !connected);
    ui.connection.classList.toggle("secondary", connected);
    ui.connection.classList.toggle("is-working", connecting || state.busyAction === "down");
    ui.connectionLabel.textContent = t(state.busyAction === "down" ? "connection.disconnecting" :
      state.busyAction === "up" ? "connection.connecting" : current === "Starting" ? "connection.cancel" :
        connected ? "connection.disconnect" : "connection.connect");
    document.querySelectorAll("[data-setting]").forEach((control) => {
      control.disabled = disabled || !state.settingsConfirmed;
      const pending = state.pendingSetting && state.pendingSetting.key === control.dataset.setting;
      const row = control.closest(".setting-row");
      row.dataset.pending = pending ? "true" : "false";
      row.setAttribute("aria-busy", pending ? "true" : "false");
    });
    const exitNodeConfigured = state.status && state.status.exitNodeConfigured === true;
    ui.exitLan.disabled = disabled || !state.settingsConfirmed || !exitNodeConfigured;
    ui.exitLanDescription.textContent = t(!state.status ? "settings.exitLanWaiting" :
      exitNodeConfigured ? "settings.exitLanDescription" : "settings.exitLanUnavailable");
    renderNetwork();
    const networkDisabled = disabled || !state.settingsConfirmed;
    const draft = state.networkDraft;
    ui.exitNodeEnabled.disabled = networkDisabled || !state.status;
    ui.exitNodeSelect.disabled = networkDisabled || !state.exitNodes;
    ui.exitNodeRefresh.disabled = !state.available || !state.pageActive || state.exitNodesLoading;
    ui.advertiseRoutes.disabled = networkDisabled;
    ui.exitNodeIpv6Takeover.disabled = disabled || !state.status;
    ui.magicDNSEnabled.disabled = disabled || !state.status;
    ui.advertiseExitNode.disabled = networkDisabled || (exitAdvertisementBlocked() && draft.advertiseExitNode !== true);
    ui.advertiseSave.disabled = networkDisabled || (draft.routes === null && draft.advertiseExitNode === null) ||
      (draft.advertiseExitNode === true && exitAdvertisementBlocked()) ||
      Boolean(draft.routes !== null && validateRoutes(ui.advertiseRoutes.value));
    ui.run.textContent = t(state.busyAction === "command" ? "command.running" : "command.run");
    ui.consoleLabel.textContent = t(state.busyAction === "console" ? "console.opening" : "console.open");
    renderAbout();
    renderLogin();
    ui.language.disabled = state.busy;
    ui.language.value = I18n.preference();
    ui.main.setAttribute("aria-busy", state.busy ? "true" : "false");
    for (const [id, action] of [["refresh", "status"], ["refresh-devices", "devices"]]) {
      $(id).classList.toggle("is-working", state.busyAction === action);
      $(id).setAttribute("aria-busy", state.busyAction === action ? "true" : "false");
    }
    const settingsMessage = !state.settingsConfirmed && (state.settings || state.settingsError) ? t("settings.unconfirmed") :
      state.settingsError ? t("settings.failed") :
        t(!state.settings ? "settings.unread" : state.busyAction === "settings" ? "settings.applying" : "settings.automatic");
    ui.settingsHint.textContent = settingsMessage + (state.settingsError ? " " + viewText(state.settingsError) : "");
    ui.settingsHint.dataset.kind = state.settingsError ? "error" : "info";
    ui.settingsHint.setAttribute("role", state.settingsError ? "alert" : "status");
    if (!state.status) ui.description.textContent = state.busy ? t("state.reading") : "";
    renderBinary();
    renderTaildrop();
  }

  function encodeRequest(payload) {
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    const encoded = btoa(binary);
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw new UIError("error.encode");
    return encoded;
  }

  function rpc(payload) {
    if (!state.available || !trustedEnvironment()) return Promise.reject(new UIError("error.preview"));
    // User text stays inside JSON data; only base64 enters this fixed command.
    // Keep 'system' as a preference so the native module card also follows Android.
    const encoded = encodeRequest({ ...payload, locale: I18n.preference() });
    const callbackName = "shellscaled_rpc_" + Date.now() + "_" + (++callbackSequence);
    return new Promise((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        settled = true;
        clearTimeout(timer);
        delete window[callbackName];
      };
      const timer = setTimeout(() => {
        cleanup();
        // A timed-out mutation may already have run. Never automatically resend it.
        reject(new UIError("error.timeout"));
      }, payload.action === "binary-update" ? BINARY_UPDATE_TIMEOUT_MS : RPC_TIMEOUT_MS);
      const complete = (errno, stdout) => {
        if (settled) return;
        cleanup();
        try {
          if (typeof stdout !== "string" || stdout.length > 1500000) throw new UIError("error.response");
          let result;
          try {
            result = JSON.parse(stdout.trim());
          } catch (_) {
            throw new UIError(Number(errno) !== 0 ? "error.unavailable" : "error.response");
          }
          if (!result || typeof result !== "object" || Array.isArray(result) || typeof result.ok !== "boolean") {
            throw new UIError("error.response");
          }
          if (Number(errno) !== 0 && result.ok) throw new UIError("error.unexpectedExit");
          resolve(result);
        } catch (error) {
          reject(error);
        }
      };
      let stdout = "";
      const callback = Object.assign(complete, {
        stdout: { emit(event, data) {
          if (settled || event !== "data") return;
          if (typeof data !== "string" || stdout.length + data.length > 1500000) {
            cleanup();
            reject(new UIError("error.response"));
          } else stdout += data + "\n";
        } },
        stderr: { emit() { /* Native errors are projected by the helper's JSON. */ } },
        emit(event, value) {
          if (event === "exit") complete(value, stdout);
          else if (event === "error" && !settled) {
            cleanup();
            reject(new UIError("error.bridge"));
          }
        },
      });
      window[callbackName] = callback;
      // Give pending/pressed states an actual paint before entering Java.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (settled) return;
        if (!state.pageActive) {
          cleanup();
          reject(new UIError("error.unavailable"));
          return;
        }
        try {
          if (typeof window.ksu.spawn === "function") {
            window.ksu.spawn(RPC_PROGRAM, JSON.stringify(["rpc", encoded]), "{}", callbackName);
          } else {
            window.ksu.exec(RPC_PROGRAM + " rpc " + encoded, "{}", callbackName);
          }
        } catch (_) {
          cleanup();
          reject(new UIError("error.bridge"));
        }
      }));
    });
  }

  function requireSuccess(result) {
    if (!result.ok) {
      if (typeof result.error === "string" && result.error) throw new NativeError(result.error.slice(0, 2000));
      throw new UIError("error.operation");
    }
    return result;
  }

  function validSettings(value) {
    return value && typeof value === "object" && SETTING_KEYS.every((key) => typeof value[key] === "boolean");
  }

  function confirmedSettings(result) {
    // A successful service-status response can contain default false values
    // when LocalAPI is unavailable. Those are not a preferences snapshot.
    return result.daemonRunning === true && result.state !== "ServiceStopped" && result.state !== "ServiceError" &&
      validSettings(result.settings);
  }

  function syncSettings() {
    document.querySelectorAll("[data-setting]").forEach((control) => {
      const key = control.dataset.setting;
      control.checked = state.pendingSetting && state.pendingSetting.key === key ? state.pendingSetting.value :
        Boolean(state.settings && state.settings[key]);
    });
  }

  function safeLoginURL(value) {
    if (typeof value !== "string" || value.length > 2048) return "";
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password ? value : "";
    } catch (_) {
      return "";
    }
  }

  function renderLogin() {
    const needsLogin = state.status && state.status.state === "NeedsLogin";
    const opening = state.busyAction === "login";
    const loginURL = needsLogin ? safeLoginURL(state.status.loginURL) : "";
    ui.loginCard.hidden = !needsLogin;
    ui.loginURL.value = loginURL;
    if ((ui.copyLogin.dataset.copy || "") !== loginURL) invalidateCopyControl(ui.copyLogin);
    if (loginURL) ui.copyLogin.dataset.copy = loginURL;
    else delete ui.copyLogin.dataset.copy;
    ui.copyLogin.disabled = !needsLogin || !loginURL || !state.available || state.busy || !state.pageActive;
    updateCopyFeedback(ui.copyLogin);
    ui.login.disabled = !needsLogin || !state.available || state.busy || !state.pageActive;
    ui.login.classList.toggle("is-working", opening);
    ui.login.setAttribute("aria-busy", opening ? "true" : "false");
    ui.loginLabel.textContent = t(opening ? "login.opening" : "login.action");
    ui.loginMessage.textContent = state.loginError ? t("login.failed") + " " + viewText(state.loginError) :
      state.loginOpened ? t("login.opened") : "";
    ui.loginMessage.hidden = !ui.loginMessage.textContent;
    ui.loginMessage.dataset.kind = state.loginError ? "error" : "info";
    ui.loginMessage.setAttribute("role", state.loginError ? "alert" : "status");
  }

  function renderTaildrop() {
    if (typeof state.status?.taildropPath === "string" && state.status.taildropPath) {
      state.taildropPath = state.status.taildropPath.slice(0, 512);
    }
    if (ui.taildropPath.value !== state.taildropPath) ui.taildropPath.value = state.taildropPath;
    const saving = state.busyAction === "taildrop-path";
    ui.taildropChooseLabel.textContent = t(saving ? "taildrop.saving" : "taildrop.choose");
    ui.taildropReceiveLabel.textContent = t(state.busyAction === "taildrop-receive" ? "taildrop.receiving" : "taildrop.receive");
    ui.taildropChoose.classList.toggle("is-working", saving);
    ui.taildropChoose.setAttribute("aria-busy", String(saving));
    ui.taildropReceive.classList.toggle("is-working", state.busyAction === "taildrop-receive");
    ui.taildropMessage.textContent = state.taildropError ? viewText(state.taildropError) :
      state.taildropFeedback ? t("taildrop." + state.taildropFeedback) : "";
    ui.taildropMessage.hidden = !ui.taildropMessage.textContent;
    ui.taildropMessage.dataset.kind = state.taildropError ? "error" : "info";
    ui.taildropMessage.setAttribute("role", state.taildropError ? "alert" : "status");
    const disabled = !state.available || state.busy || !state.pageActive;
    ui.taildropPath.disabled = disabled;
    ui.taildropBrowse.disabled = disabled;
    ui.taildropReceive.disabled = disabled || !state.taildropPath;
    ui.taildropBrowser.hidden = !state.taildropBrowserPath;
    ui.taildropBrowserCurrent.textContent = state.taildropBrowserPath;
    const atRoot = ["/storage/emulated/0", "/sdcard"].includes(state.taildropBrowserPath);
    ui.taildropBrowserUp.disabled = disabled || state.taildropBrowserBusy || !state.taildropBrowserPath || atRoot;
    ui.taildropChoose.disabled = disabled || state.taildropBrowserBusy || !state.taildropBrowserPath || atRoot;
    // Status/busy updates must leave directory focus and scroll position intact.
    const signature = JSON.stringify([I18n.locale(), state.taildropBrowserPath, state.taildropBrowserBusy,
      state.taildropDirectories, state.taildropDirectoriesTruncated]);
    if (ui.taildropDirectoryList.dataset.signature !== signature) {
      ui.taildropDirectoryList.replaceChildren();
      if (state.taildropBrowserBusy || !state.taildropDirectories.length) {
        const empty = document.createElement("p");
        empty.className = "empty-copy";
        empty.textContent = t(state.taildropBrowserBusy ? "taildrop.browsing" : "taildrop.empty");
        ui.taildropDirectoryList.appendChild(empty);
      } else {
        for (const directory of state.taildropDirectories) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "taildrop-directory";
          button.textContent = directory.name;
          button.dataset.path = directory.path;
          button.setAttribute("role", "option");
          ui.taildropDirectoryList.appendChild(button);
        }
      }
      if (state.taildropDirectoriesTruncated) {
        const more = document.createElement("p");
        more.className = "empty-copy";
        more.textContent = t("taildrop.more");
        ui.taildropDirectoryList.appendChild(more);
      }
      ui.taildropDirectoryList.dataset.signature = signature;
    }
    ui.taildropDirectoryList.querySelectorAll("button").forEach((button) => { button.disabled = disabled; });
  }

  async function browseTaildrop(path = "") {
    if (state.busy || state.taildropBrowserBusy || !state.available || !state.pageActive) return;
    const version = ++state.taildropBrowserRequestVersion;
    state.busy = true;
    state.busyAction = "taildrop-browse";
    state.taildropBrowserBusy = true;
    state.taildropError = null;
    clearFeedback("taildropFeedback");
    state.taildropBrowserPath = path || "/storage/emulated/0";
    state.taildropDirectories = [];
    state.taildropDirectoriesTruncated = false;
    updateControls();
    renderTaildrop();
    try {
      const result = requireSuccess(await rpc({ action: "taildrop-list", path: state.taildropBrowserPath }));
      if (!state.pageActive || version !== state.taildropBrowserRequestVersion) return;
      state.taildropBrowserPath = typeof result.taildropPath === "string" ? result.taildropPath : state.taildropBrowserPath;
      state.taildropDirectories = Array.isArray(result.taildropDirectories) ? result.taildropDirectories.filter((item) =>
        item && typeof item.name === "string" && typeof item.path === "string").slice(0, 128) : [];
      state.taildropDirectoriesTruncated = result.taildropDirectoriesTruncated === true;
    } catch (error) {
      if (!state.pageActive || version !== state.taildropBrowserRequestVersion) return;
      state.taildropError = errorView(error);
      state.taildropBrowserPath = "";
    } finally {
      if (!state.pageActive || version !== state.taildropBrowserRequestVersion) return;
      state.taildropBrowserBusy = false;
      finishBusy();
    }
  }

  function chooseTaildropDirectory(path) {
    if (ui.taildropChoose.disabled || !state.pageActive || !path || path !== state.taildropBrowserPath) return;
    taildropAction("taildrop-path", path);
  }

  async function taildropAction(action, value = state.taildropPath) {
    const feedback = feedbackContext("taildrop");
    if (state.busy || !state.available || !state.pageActive) return;
    if (typeof value !== "string" || value.length > 512 || !value.startsWith("/")) {
      state.taildropError = { key: "taildrop.invalid" };
      renderTaildrop();
      return;
    }
    state.taildropError = null;
    clearFeedback("taildropFeedback");
    state.busy = true;
    state.busyAction = action;
    const version = ++state.taildropActionRequestVersion;
    updateControls();
    try {
      const result = requireSuccess(await rpc({ action, path: value }));
      if (!state.pageActive || version !== state.taildropActionRequestVersion) return;
      if (typeof result.taildropPath !== "string" || !result.taildropPath) throw new UIError("error.status");
      if (state.status) state.status.taildropPath = result.taildropPath;
      state.taildropPath = result.taildropPath;
      if (action === "taildrop-path") {
        state.taildropBrowserPath = "";
        state.taildropDirectories = [];
        state.taildropDirectoriesTruncated = false;
      }
      setFeedback("taildropFeedback", action === "taildrop-receive" ? "received" : "saved", renderTaildrop, feedback);
      renderTaildrop();
    } catch (error) {
      if (state.pageActive && version === state.taildropActionRequestVersion) state.taildropError = errorView(error);
    } finally {
      finishBusy();
    }
  }

  function renderFreshness() {
    const values = state.lastUpdated ? {
      time: new Intl.DateTimeFormat(I18n.locale(), { hour: "2-digit", minute: "2-digit" }).format(state.lastUpdated),
    } : {};
    ui.freshness.textContent = t("freshness." + state.freshness, values);
  }

  function renderPresentation() {
    const result = state.status;
    if (result) {
      const name = Object.prototype.hasOwnProperty.call(STATE_TONES, result.state) ? result.state : "NoState";
      ui.title.textContent = t("state." + name + ".title");
      ui.description.textContent = t("state." + name + ".description");
      ui.card.dataset.tone = STATE_TONES[name];
      ui.version.textContent = typeof result.version === "string" ? "v" + result.version.replace(/^v/, "").slice(0, 30) : "—";
      ui.service.textContent = t(result.daemonRunning ? "service.running" : "service.stopped");
    } else {
      ui.title.textContent = t("state.unread");
      ui.description.textContent = state.busy ? t("state.reading") : "";
      ui.service.textContent = t("service.unread");
    }
    renderFreshness();
    const ips = result && Array.isArray(result.ips) ?
      result.ips.filter((ip) => typeof ip === "string" && ip.length <= 80).slice(0, 4) : [];
    const signature = Boolean(result) + "\n" + ips.join("\n");
    if (signature !== state.addressSignature) {
      clearCopyControls(ui.addresses);
      ui.addresses.replaceChildren();
      if (ips.length) {
        for (const ip of ips) ui.addresses.appendChild(createCopyControl(ip, "ip", "address"));
      } else {
        const empty = document.createElement("p");
        empty.className = "empty-copy";
        ui.addresses.appendChild(empty);
      }
      state.addressSignature = signature;
    }
    const empty = ui.addresses.querySelector(".empty-copy");
    if (empty) {
      empty.textContent = t(result ? "overview.addressEmpty" : "overview.addressWaiting");
    }
    ui.addresses.querySelectorAll(".copy-control").forEach(updateCopyFeedback);
    renderLogin();
  }

  function renderStatus(result) {
    if (!state.pageActive) return;
    if (typeof result.state !== "string" || typeof result.daemonRunning !== "boolean") throw new UIError("error.status");
    if (state.dnsResult && (result.exitNodeTarget !== state.status?.exitNodeTarget ||
        result.magicDNS?.mode !== state.status?.magicDNS?.mode ||
        result.magicDNS?.privateDns !== state.status?.magicDNS?.privateDns ||
        JSON.stringify(result.ips) !== JSON.stringify(state.status?.ips))) clearFeedback("dnsResult");
    state.status = result;
    if (result.state !== "NeedsLogin") {
      state.loginError = null;
      clearFeedback("loginOpened");
    }
    syncUpdateChannel(result.updateChannel);
    if (state.binary && typeof result.version === "string" && result.version) {
      state.binary.currentVersion = result.version.slice(0, 80);
    }
    state.lastUpdated = new Date();
    state.freshness = "updated";
    state.settingsConfirmed = confirmedSettings(result);
    if (state.settingsConfirmed) {
      state.settings = Object.fromEntries(SETTING_KEYS.map((key) => [key, result.settings[key]]));
    }
    syncSettings();
    renderPresentation();
    renderNetwork();
    updateControls();
  }

  function markFreshness(kind) {
    state.freshness = kind;
    if (kind === "stale" || kind === "verify") state.settingsConfirmed = false;
    renderFreshness();
  }

  function finishBusy() {
    const completedAction = state.busyAction;
    state.busy = false;
    state.busyAction = "";
    updateControls();
    if (!state.pageActive) return;
    if (completedAction === "devices") renderDevices();
    if (state.queuedBinaryAction) {
      const action = state.queuedBinaryAction;
      const feedback = state.queuedBinaryContext;
      state.queuedBinaryAction = "";
      state.queuedBinaryContext = null;
      runBinaryAction(action === "binary-update" && !binaryUpdateAvailable() ? "binary-check" : action, feedback);
    } else if (state.refreshAfterBusy) {
      state.refreshAfterBusy = false;
      refresh(false, true);
    } else if (state.deviceRefreshPending && state.activeTab === "devices") {
      loadDevices();
    }
  }

  async function refresh(manual = false, reconcile = false) {
    const feedback = feedbackContext();
    if (state.busy || !state.available || !state.pageActive) return;
    if (!manual && !reconcile && state.activeTab === "taildrop") return;
    const reconcilingSettings = !state.settingsConfirmed && state.settingsError !== null;
    state.busy = true;
    state.busyAction = "status";
    updateControls();
    try {
      renderStatus(requireSuccess(await rpc({ action: "status" })));
      if (manual) message("notice.updated", "info", "status", {}, feedback);
      else if (!reconcile && state.notice && state.notice.source === "status") message("");
    } catch (error) {
      markFreshness("stale");
      if (reconcilingSettings) state.settingsError = errorView(error);
      else showError(error, "status", feedback);
    } finally {
      finishBusy();
    }
  }

  async function change(action, extra = {}) {
    const feedback = feedbackContext("overview");
    if (state.busy || !state.available || !state.pageActive) return;
    state.busy = true;
    state.busyAction = action;
    message("");
    updateControls();
    try {
      const result = requireSuccess(await rpc({ action, ...extra }));
      const status = typeof result.state === "string" ? result : requireSuccess(await rpc({ action: "status" }));
      renderStatus(status);
    } catch (error) {
      showError(error, "operation", feedback);
      markFreshness("verify");
    } finally {
      finishBusy();
    }
  }

  async function applySetting(control) {
    const key = control.dataset.setting;
    if (control.disabled || state.busy || !state.available || !state.pageActive || !state.settingsConfirmed ||
        !SETTING_KEYS.includes(key) || (key === "exitNodeAllowLanAccess" && state.status?.exitNodeConfigured !== true)) {
      syncSettings();
      return;
    }
    const value = control.checked;
    if (value === state.settings[key]) return;
    state.pendingSetting = { key, value };
    state.settingsError = null;
    state.busy = true;
    state.busyAction = "settings";
    updateControls();
    try {
      const result = requireSuccess(await rpc({ action: "settings", settings: { [key]: value } }));
      const status = typeof result.state === "string" ? result : requireSuccess(await rpc({ action: "status" }));
      if (!confirmedSettings(status)) throw new UIError("error.status");
      state.pendingSetting = null;
      renderStatus(status);
    } catch (error) {
      if (state.pageActive) {
        state.settingsError = errorView(error);
        markFreshness("verify");
        // A timeout can occur after the daemon applied the edit. Re-read its
        // state rather than leaving an unconfirmed optimistic switch value.
        state.refreshAfterBusy = true;
      }
    } finally {
      state.pendingSetting = null;
      syncSettings();
      finishBusy();
    }
  }

  function clippedOutput(value) {
    if (typeof value !== "string") return "";
    if (value.length <= MAX_OUTPUT_LENGTH) return value;
    const count = new Intl.NumberFormat(I18n.locale()).format(MAX_OUTPUT_LENGTH);
    return value.slice(0, MAX_OUTPUT_LENGTH) + "\n\n" + t("command.clipped", { count });
  }

  function renderOutput() {
    const output = state.output;
    ui.exit.hidden = output.kind !== "result";
    if (output.kind === "idle") {
      ui.output.textContent = t("command.waiting");
    } else if (output.kind === "running") {
      ui.output.textContent = t("command.running");
    } else if (output.kind === "error") {
      ui.output.textContent = viewText(output.error);
    } else {
      const result = output.result;
      const stdout = clippedOutput(result.stdout);
      const stderr = clippedOutput(result.stderr);
      const chunks = [];
      if (stdout) chunks.push(stdout);
      if (stderr) chunks.push((stdout ? "\n" + t("command.errorOutput") + "\n" : "") + stderr);
      if (typeof result.error === "string" && result.error) {
        chunks.push("\n" + (output.locale === I18n.locale() ? result.error.slice(0, 2000) : t("error.operation")));
      }
      if (result.truncated) chunks.push("\n" + t("command.truncated"));
      ui.output.textContent = chunks.join("\n").trim() || t(result.ok ? "command.empty" : "command.incomplete");
      const exitCode = Number.isInteger(result.exitCode) ? result.exitCode : null;
      ui.exit.textContent = exitCode === null ? t(result.ok ? "command.complete" : "command.rejected") : t("command.exitCode", { code: exitCode });
      ui.exit.dataset.tone = result.ok && (exitCode === null || exitCode === 0) ? "success" : "error";
    }
  }

  async function runCommand(event) {
    const feedback = feedbackContext("command");
    event.preventDefault();
    if (state.busy || !state.available || !state.pageActive) return;
    const command = ui.command.value.trim();
    if (!command || command.length > MAX_COMMAND_LENGTH || !/^(tailscale|tailscaled)(?:\s|$)/.test(command)) {
      message("error.command", "error", "operation", {}, feedback);
      ui.command.focus();
      return;
    }
    // Native validation is the permission boundary; this is only an input hint.
    state.busy = true;
    state.busyAction = "command";
    state.output = { kind: "running" };
    renderOutput();
    message("");
    updateControls();
    try {
      const result = await rpc({ action: "command", command });
      if (!state.pageActive) return;
      state.output = { kind: "result", result, locale: I18n.locale() };
      renderOutput();
      if (!result.ok) message("notice.commandFailed", "error", "operation", {}, feedback);
      try {
        renderStatus(requireSuccess(await rpc({ action: "status" })));
      } catch (_) {
        markFreshness("verify");
      }
    } catch (error) {
      if (!state.pageActive) return;
      state.output = { kind: "error", error: errorView(error) };
      renderOutput();
      message("notice.commandUnavailable", "error", "operation", {}, feedback);
    } finally {
      finishBusy();
    }
  }

  function applyLanguage() {
    I18n.applyDocument();
    // A previous native error belongs to its original language; request a fresh
    // status instead of trying to translate arbitrary device text in JavaScript.
    if (state.notice && state.notice.raw !== undefined) clearFeedback("notice");
    renderPresentation();
    renderNotice();
    renderOutput();
    renderDevices();
    renderConsoleMessage();
    document.querySelectorAll(".copy-control[data-copy]").forEach(updateCopyFeedback);
    syncSettings();
    updateControls();
    if (state.busy) state.refreshAfterBusy = true;
    else refresh(false);
  }

  function selectTab(name, focus = false) {
    const changed = state.activeTab !== name;
    if (changed) resetFeedback();
    state.activeTab = name;
    for (const tab of document.querySelectorAll("[data-tab]")) {
      const selected = tab.dataset.tab === name;
      tab.classList.toggle("active", selected);
      tab.setAttribute("aria-selected", selected ? "true" : "false");
      tab.tabIndex = selected ? 0 : -1;
      $("panel-" + tab.dataset.tab).hidden = !selected;
      if (selected && focus) tab.focus();
    }
    if (changed) {
      renderNotice();
      updateControls();
    }
    if (name === "devices" && !state.devices && !state.devicesError) loadDevices();
    if (name === "settings") {
      loadExitNodes();
      if (!state.settingsConfirmed) {
        if (state.busy) state.refreshAfterBusy = true;
        else refresh(false);
      }
    }
    if (name === "taildrop" && !state.status) {
      if (state.busy) state.refreshAfterBusy = true;
      else refresh(false, true);
    }
  }

  function showRipple(event) {
    if (!(event.target instanceof Element)) return;
    const control = event.target.closest("button.button, button.icon-button, button.tab, button.about-link, button.copy-control");
    if (!control || control.disabled || control.dataset.copyPending || (event.type === "click" && event.detail !== 0)) return;
    const bounds = control.getBoundingClientRect();
    const size = Math.hypot(bounds.width, bounds.height) * 2;
    const pointer = event.type === "pointerdown";
    const x = pointer ? event.clientX - bounds.left : bounds.width / 2;
    const y = pointer ? event.clientY - bounds.top : bounds.height / 2;
    const ripple = document.createElement("span");
    ripple.className = "button-ripple";
    ripple.setAttribute("aria-hidden", "true");
    ripple.style.width = ripple.style.height = size + "px";
    ripple.style.left = x - size / 2 + "px";
    ripple.style.top = y - size / 2 + "px";
    control.appendChild(ripple);
    setTimeout(() => ripple.remove(), 600);
  }

  document.addEventListener("pointerdown", showRipple, true);
  document.addEventListener("click", showRipple, true);
  document.querySelectorAll("[data-tab]").forEach((tab) => {
    tab.addEventListener("click", () => selectTab(tab.dataset.tab));
    tab.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const names = [...document.querySelectorAll("[data-tab]")].map((item) => item.dataset.tab);
      let next = names.indexOf(tab.dataset.tab);
      if (event.key === "ArrowLeft") next = (next + names.length - 1) % names.length;
      if (event.key === "ArrowRight") next = (next + 1) % names.length;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = names.length - 1;
      selectTab(names[next], true);
    });
  });
  $("refresh").addEventListener("click", () => refresh(true));
  $("refresh-devices").addEventListener("click", () => loadDevices());
  ui.deviceSearch.addEventListener("input", renderDevices);
  ui.exitNodeEnabled.addEventListener("change", () => {
    if (ui.exitNodeEnabled.disabled) { updateControls(); return; }
    state.exitNodeEnabledDraft = ui.exitNodeEnabled.checked;
    clearFeedback("networkFeedback");
    state.networkError = null;
    if (!ui.exitNodeEnabled.checked && state.status?.exitNodeConfigured) applyExitNode("");
    else updateControls();
  });
  ui.exitNodeRefresh.addEventListener("click", () => {
    loadExitNodes();
    if (!state.settingsConfirmed) {
      if (state.busy) state.refreshAfterBusy = true;
      else refresh(false);
    }
  });
  ui.advertiseSave.addEventListener("click", saveAdvertisement);
  ui.exitNodeIpv6Takeover.addEventListener("change", () => applyExitIpv6(ui.exitNodeIpv6Takeover.checked));
  ui.magicDNSEnabled.addEventListener("change", () => applyMagicDNS(ui.magicDNSEnabled.checked));
  ui.dnsCheck.addEventListener("click", checkMagicDNS);
  ui.exitNodeSelect.addEventListener("change", () => {
    const selected = ui.exitNodeSelect.selectedOptions[0];
    if (ui.exitNodeSelect.disabled || !ui.exitNodeEnabled.checked || !selected || selected.disabled ||
        !selected.value || selected.value === currentExitNode()) { updateControls(); return; }
    applyExitNode(selected.value);
  });
  const editAdvertisement = (field, value) => {
    state.networkDraft[field] = value;
    clearFeedback("advertiseFeedback");
    state.advertiseError = null;
    updateControls();
  };
  ui.advertiseRoutes.addEventListener("input", () => editAdvertisement("routes", ui.advertiseRoutes.value));
  ui.advertiseExitNode.addEventListener("change", () => editAdvertisement("advertiseExitNode", ui.advertiseExitNode.checked));
  ui.console.addEventListener("click", openConsole);
  ui.about.addEventListener("click", openAbout);
  ui.login.addEventListener("click", startLogin);
  ui.binaryAction.addEventListener("click", () => runBinaryAction(binaryUpdateAvailable() ? "binary-update" : "binary-check"));
  ui.binaryChannel.addEventListener("change", () => setBinaryChannel(ui.binaryChannel.value));
  ui.taildropReceive.addEventListener("click", () => taildropAction("taildrop-receive"));
  ui.taildropBrowse.addEventListener("click", () => browseTaildrop(state.taildropPath || ""));
  ui.taildropBrowserUp.addEventListener("click", () => {
    if (!state.taildropBrowserPath) return;
    const parent = state.taildropBrowserPath.replace(/\/[^/]+$/, "") || "/";
    browseTaildrop(parent === "/storage/emulated" ? "/storage/emulated/0" : parent);
  });
  ui.taildropChoose.addEventListener("click", () => chooseTaildropDirectory(state.taildropBrowserPath));
  ui.taildropDirectoryList.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest("button[data-path]") : null;
    if (target) browseTaildrop(target.dataset.path || "");
  });
  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const control = event.target.closest("button.copy-control[data-copy]");
    if (control) {
      event.preventDefault();
      copyFromControl(control);
    }
  });
  ui.connection.addEventListener("click", () => {
    if (state.status) change(["Running", "Starting"].includes(state.status.state) ? "down" : "up");
  });
  document.querySelectorAll("[data-setting]").forEach((control) => {
    control.addEventListener("change", () => applySetting(control));
  });
  ui.language.addEventListener("change", () => {
    if (state.busy) {
      ui.language.value = I18n.preference();
      return;
    }
    I18n.setPreference(ui.language.value);
    applyLanguage();
  });
  window.addEventListener("languagechange", () => {
    if (I18n.preference() === "system") applyLanguage();
  });
  document.querySelectorAll("[data-example]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.command.value = button.dataset.example;
      ui.command.focus();
    });
  });
  $("command-form").addEventListener("submit", runCommand);
  $("clear-command").addEventListener("click", () => {
    if (state.busyAction === "command") return;
    ui.command.value = "";
    state.output = { kind: "idle" };
    renderOutput();
  });
  // Keep auth links and arbitrary output out of navigation in this root WebView.
  document.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest("a")) event.preventDefault();
  }, true);
  document.addEventListener("submit", (event) => event.preventDefault());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    refresh(false);
    if (state.activeTab === "settings") loadExitNodes();
  });
  window.addEventListener("pagehide", () => {
    resetFeedback();
    state.pageActive = false;
    if (state.busyAction === "taildrop-browse") {
      state.busy = false;
      state.busyAction = "";
    }
    state.deviceRequestVersion++;
    state.deviceRefreshPending = false;
    state.refreshAfterBusy = false;
    state.queuedBinaryAction = "";
    state.queuedBinaryContext = null;
    state.devices = null;
    state.devicesError = null;
    state.deviceRenderSignature = null;
    state.consoleError = null;
    state.aboutRequestVersion++;
    state.aboutError = null;
    state.loginRequestVersion++;
    state.loginError = null;
    clearFeedback("loginOpened");
    state.binaryRequestVersion++;
    state.binary = null;
    clearFeedback("binaryFeedback");
    state.binaryError = null;
    state.binaryErrorKind = "";
    state.updateChannel = null;
    state.binaryChannelPending = null;
    clearFeedback("networkFeedback");
    state.networkError = null;
    clearFeedback("advertiseFeedback");
    state.advertiseError = null;
    state.networkDraft = { exitNode: null, routes: null, advertiseExitNode: null };
    ui.advertiseRoutes.value = "";
    ui.advertiseExitNode.checked = false;
    state.networkRequestVersion++;
    state.exitNodeEnabledDraft = null;
    state.exitIpv6Pending = null;
    state.exitNodesRequestVersion++;
    state.exitNodes = null;
    state.exitNodesLoading = false;
    state.exitNodesError = null;
    state.taildropPath = "";
    clearFeedback("taildropFeedback");
    state.taildropError = null;
    state.taildropBrowserPath = "";
    state.taildropDirectories = [];
    state.taildropDirectoriesTruncated = false;
    state.taildropBrowserBusy = false;
    state.taildropBrowserRequestVersion++;
    state.taildropActionRequestVersion++;
    state.status = null;
    state.settings = null;
    state.settingsConfirmed = false;
    state.pendingSetting = null;
    state.settingsError = null;
    syncSettings();
    state.lastUpdated = null;
    state.freshness = "waiting";
    state.addressSignature = null;
    clearFeedback("notice");
    clearCopyControls();
    document.querySelectorAll(".copy-control").forEach((control) => {
      delete control.dataset.copy;
      delete control.dataset.copyState;
    });
    ui.loginURL.value = "";
    ui.deviceSearch.value = "";
    ui.command.value = "";
    ui.taildropPath.value = "";
    state.output = { kind: "idle" };
    renderPresentation();
    renderDevices();
    renderConsoleMessage();
    renderAbout();
    renderNotice();
    renderOutput();
    renderBinary();
    renderNetwork();
    updateControls();
  });
  window.addEventListener("pageshow", () => {
    if (state.pageActive) return;
    state.pageActive = true;
    if (state.activeTab === "settings") loadExitNodes();
    if (state.activeTab === "devices") state.deviceRefreshPending = true;
    if (state.busy) state.refreshAfterBusy = true;
    else refresh(false, true);
  });

  ui.preview.hidden = state.available;
  I18n.applyDocument();
  renderPresentation();
  renderOutput();
  renderDevices();
  renderNetwork();
  renderConsoleMessage();
  updateControls();
  if (state.available) {
    refresh(false);
    setInterval(() => {
      if (document.visibilityState === "visible" && state.activeTab !== "taildrop") {
        refresh(false);
        if (state.activeTab === "settings") loadExitNodes();
      }
    }, 15000);
  }
})();
