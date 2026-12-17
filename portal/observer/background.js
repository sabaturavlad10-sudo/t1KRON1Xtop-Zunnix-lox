importScripts("classify.js");
const portal = "https://chernihiv-employee-portal.onrender.com/observer/";
const store = chrome.storage.local;
let running = false;
async function api(action, body, token) {
  const r = await fetch(portal + action, {
    method: "POST",
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!r.ok)
    throw Error(
      r.status === 409
        ? action === "enroll"
          ? "Код истёк или неверен"
          : "Проверьте привязку в кабинете"
        : "Портал временно недоступен · " + r.status,
    );
  return await r.json();
}
async function scan(ids) {
  const signals = {};
  const url = "https://presence.roblox.com/v1/presence/users";
  const { retry } = await store.get("retry");
  if (retry > Date.now()) return { health: "limited", signals };
  try {
    for (let i = 0; i < ids.length; i += 50) {
      const block = ids.slice(i, i + 50);
      const read = async (headers = {}) =>
        fetch(url, {
          method: "POST",
          credentials: "include",
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.timeout(6000),
          headers: { "Content-Type": "application/json", ...headers },
          body: JSON.stringify({ userIds: block }),
        });
      let r = await read();
      if (r.status === 403 && r.headers.get("x-csrf-token"))
        r = await read({ "x-csrf-token": r.headers.get("x-csrf-token") });
      if (r.status === 401 || r.status === 403)
        return { health: "auth", signals: {} };
      if (r.status === 429) {
        await store.set({
          retry:
            Date.now() +
            1000 * Math.max(60, Number(r.headers.get("retry-after")) || 60),
        });
        return { health: "limited", signals: {} };
      }
      if (!r.ok) throw Error();
      const { userPresences } = await r.json();
      for (const id of block)
        signals[id] = await classify(
          userPresences.find((row) => row.userId === id),
        );
    }
    return { health: "ok", signals };
  } catch {
    return { health: "error", signals: {} };
  }
}
async function cycle() {
  if (running) return;
  running = true;
  try {
    const { token } = await store.get("token");
    if (!token) return;
    const { ids, nonce } = await api("roster", {}, token);
    const batch = await scan(ids);
    await api("sample", { nonce, ...batch }, token);
    const count = Object.values(batch.signals).filter(
      (x) => x.state === "hamburg",
    ).length;
    const status = {
      ok: "В игре " + count + " из " + ids.length,
      auth: "Войдите на Roblox в этом профиле браузера. Проверьте разрешения расширения.",
      limited: "Лимит Roblox. Следующая проверка автоматически.",
      error: "Roblox не отвечает",
    }[batch.health];
    await store.set({ status, at: Date.now() });
  } catch (e) {
    await store.set({ status: e.message, at: Date.now() });
  } finally {
    running = false;
  }
}
async function schedule() {
  await store.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
  if (!(await chrome.alarms.get("sync")))
    await chrome.alarms.create("sync", { periodInMinutes: 0.5 });
}
chrome.runtime.onInstalled.addListener(schedule);
chrome.runtime.onStartup.addListener(async () => {
  await schedule();
  await cycle();
});
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === "sync") return cycle();
});
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.url !== chrome.runtime.getURL("panel.html") || !message.code)
    return;
  (async () => {
    try {
      const { token } = await api("enroll", { code: message.code });
      await store.set({
        token,
        status: "Подключено. Получаем статусы…",
        at: Date.now(),
        retry: 0,
      });
      await schedule();
      reply({ ok: true });
      await cycle();
    } catch (e) {
      reply({ error: e.message });
    }
  })();
  return true;
});
