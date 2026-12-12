let northsideGoogleSdkPromise;
function northsideGoogleSdk() {
  if (window.google?.accounts?.id?.initialize && window.google.accounts.id.renderButton)
    return Promise.resolve(window.google.accounts.id);
  if (northsideGoogleSdkPromise) return northsideGoogleSdkPromise;
  northsideGoogleSdkPromise = new Promise((resolve, reject) => {
    const sdkUrl = "https://accounts.google.com/gsi/client";
    let script = document.getElementById("northside-google-identity-sdk");
    if (script && script.src !== sdkUrl) return reject(new Error("google_sdk_unavailable"));
    const created = !script;
    if (!script) {
      script = document.createElement("script");
      script.id = "northside-google-identity-sdk";
      script.src = sdkUrl;
      script.async = true;
      script.defer = true;
      script.referrerPolicy = "strict-origin-when-cross-origin";
    }
    const finish = error => {
      clearTimeout(timer);
      script.removeEventListener("load", loaded);
      script.removeEventListener("error", failed);
      if (error) {
        script.remove();
        reject(error);
      } else resolve(window.google.accounts.id);
    };
    const loaded = () => window.google?.accounts?.id?.initialize && window.google.accounts.id.renderButton
      ? finish() : finish(new Error("google_sdk_unavailable"));
    const failed = () => finish(new Error("google_sdk_unavailable"));
    const timer = setTimeout(failed, 12000);
    script.addEventListener("load", loaded, { once: true });
    script.addEventListener("error", failed, { once: true });
    if (created) document.head.appendChild(script);
  }).catch(error => {
    northsideGoogleSdkPromise = undefined;
    throw error;
  });
  return northsideGoogleSdkPromise;
}

function northsideGoogleConfiguration(value) {
  if (!value || value.state !== "google_ready" ||
      typeof value.clientId !== "string" || !/^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(value.clientId) ||
      typeof value.nonce !== "string" || !/^[A-Za-z0-9_-]{32,256}$/.test(value.nonce) ||
      typeof value.expiresAt !== "string" || !Number.isFinite(Date.parse(value.expiresAt)) ||
      Date.parse(value.expiresAt) <= Date.now()) throw new Error("google_unavailable");
  return value;
}

async function northsideMountGoogleButton({ container, signal, accountRef, onStatus, retry }) {
  const config = northsideGoogleConfiguration(await U({ action: "google_start" }, signal));
  if (signal.aborted) return () => {};
  onStatus({ state: "loading", message: "" });
  const identity = await northsideGoogleSdk();
  if (signal.aborted) return () => {};
  if (!container || typeof container.replaceChildren !== "function") throw new Error("google_sdk_unavailable");
  let submitted = false, chooserActive = false, retired = false, disposed = false;
  let refreshTimer;
  const clear = () => container.replaceChildren();
  const expiresAt = Date.parse(config.expiresAt);
  const refreshAt = expiresAt - 120000;
  const active = () => !signal.aborted && !disposed && !retired;
  const restart = reason => {
    if (!active() || submitted || chooserActive) return;
    retired = true;
    clearTimeout(refreshTimer);
    clear();
    onStatus({ state: "loading", message: "" });
    retry(reason);
  };
  const refreshIfIdle = () => {
    if (!active() || submitted || chooserActive) return;
    clearTimeout(refreshTimer);
    if (Date.now() < refreshAt) {
      refreshTimer = setTimeout(refreshIfIdle, refreshAt - Date.now());
      return;
    }
    // Remove a stale button before waiting for focus or an email request to finish.
    clear();
    if (document.hidden || (document.hasFocus && !document.hasFocus())) return;
    if (accountRef.current.busy) {
      refreshTimer = setTimeout(refreshIfIdle, 1000);
      return;
    }
    restart();
  };
  const cleanup = () => {
    disposed = true;
    clearTimeout(refreshTimer);
    document.removeEventListener("visibilitychange", refreshIfIdle);
    window.removeEventListener("focus", refreshIfIdle);
    clear();
  };
  document.addEventListener("visibilitychange", refreshIfIdle);
  window.addEventListener("focus", refreshIfIdle);
  // A suspended page can resume after the SDK has loaded with an old challenge.
  if (Date.now() >= refreshAt) {
    refreshIfIdle();
    return cleanup;
  }
  clear();
  identity.initialize({
    client_id: config.clientId,
    nonce: config.nonce,
    auto_select: false,
    button_auto_select: false,
    use_fedcm_for_button: true,
    callback: response => {
      if (!active() || submitted || accountRef.current.busy || response?.state !== config.nonce) return;
      chooserActive = false;
      if (Date.now() >= expiresAt) return restart("expired");
      const credential = response?.credential;
      if (typeof credential !== "string" || credential.length < 64 || credential.length > 16384 ||
          !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(credential)) {
        clear();
        retired = true;
        clearTimeout(refreshTimer);
        onStatus({ state: "error", message: "Google did not return a valid sign-in response. Try again or use an email code.", retryable: true });
        return;
      }
      submitted = true;
      clearTimeout(refreshTimer);
      clear();
      onStatus({ state: "verifying", message: "Verifying your Google account…" });
      Promise.resolve(accountRef.current.run("google", { credential })).finally(() => {
        if (!signal.aborted && !disposed) { retired = true; retry(); }
      });
    },
  });
  identity.renderButton(container, {
    type: "standard", theme: "outline", size: "large", text: "continue_with",
    shape: "rectangular", width: Math.min(360, Math.max(200, container.clientWidth || 300)),
    state: config.nonce,
    click_listener: () => {
      if (!active() || submitted || accountRef.current.busy) return;
      // This callback is a notification, not an awaitable sign-in interceptor.
      chooserActive = true;
      clearTimeout(refreshTimer);
      onStatus({ state: "choosing", message: "Complete sign-in with Google. If you canceled, try again.", retryable: true });
    },
  });
  onStatus({ state: "ready", message: "" });
  refreshTimer = setTimeout(refreshIfIdle, Math.max(0, refreshAt - Date.now()));
  return cleanup;
}

function NorthsideGoogleSignIn({ account }) {
  const container = (0,t.useRef)(null);
  const accountRef = (0,t.useRef)(account);
  const restartNotice = (0,t.useRef)("");
  accountRef.current = account;
  const [status, setStatus] = (0,t.useState)({ state: "checking", message: "" });
  const [attempt, setAttempt] = (0,t.useState)(0);
  (0,s.useFocusEffect)((0,t.useCallback)(() => {
    const controller = new AbortController();
    let cleanup = () => {};
    let configurationReady = false;
    setStatus({ state: "checking", message: "" });
    const timeout = setTimeout(() => {
      controller.abort("timeout");
      if (container.current) container.current.replaceChildren();
      setStatus(configurationReady ? { state: "error", message: "Google sign-in is taking longer than expected. Try again or use an email code.", retryable: true } : { state: "unavailable", message: "" });
    }, 15000);
    northsideMountGoogleButton({
      container: container.current,
      signal: controller.signal,
      accountRef,
      onStatus: next => { if (!controller.signal.aborted) { configurationReady = true; setStatus(next.state === "ready" && restartNotice.current ? { ...next, message: restartNotice.current } : next); } },
      retry: reason => { restartNotice.current = reason === "expired" ? "Please select Google again to finish signing in." : ""; setAttempt(value => value + 1); },
    }).then(dispose => {
      clearTimeout(timeout);
      cleanup = dispose;
      if (controller.signal.aborted) dispose();
    }).catch(error => {
      clearTimeout(timeout);
      if (controller.signal.aborted) return;
      if (container.current) container.current.replaceChildren();
      const unconfigured = !configurationReady || error?.message === "google_unavailable";
      setStatus({
        state: unconfigured ? "unavailable" : "error",
        message: unconfigured ? "" :
          "Google sign-in could not load. Try again or use an email code below.",
        retryable: !unconfigured,
      });
    });
    return () => { clearTimeout(timeout); controller.abort(); cleanup(); };
  }, [attempt]));
  if (status.state === "unavailable") return null;
  return (0,m.jsxs)(i.default, { style: { gap: 10 }, children: [
    status.state === "loading" && (0,m.jsx)(r.default, { style: C.quiet, children: "Loading Google sign-in…" }),
    (0,m.jsx)(i.default, { ref: container, pointerEvents: account.busy ? "none" : "auto", style: { minHeight: status.state === "ready" ? 44 : 0 } }),
    status.message && (0,m.jsx)(r.default, { accessibilityRole: status.state === "error" ? "alert" : undefined, style: C.quiet, children: status.message }),
    status.retryable && (0,m.jsx)(c.Button, { appearance: "storefront", secondary: true, label: "Try Google again", disabled: account.busy, onPress: () => { restartNotice.current = ""; setAttempt(value => value + 1); } }),
    status.state === "ready" && (0,m.jsx)(r.default, { style: C.quiet, children: "Or continue with an email code." }),
  ] });
}
