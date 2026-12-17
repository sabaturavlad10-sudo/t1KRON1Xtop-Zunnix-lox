import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
let messages = [],
  alarms = [],
  calls = [],
  storage = {},
  roblox = 200;
const context = {
  crypto,
  TextEncoder,
  AbortSignal,
  importScripts: () => {},
  chrome: {
    storage: {
      local: {
        get: async () => storage,
        set: async (x) => Object.assign(storage, x),
        setAccessLevel: async () => {},
      },
    },
    runtime: {
      onMessage: { addListener: (f) => messages.push(f) },
      getURL: (x) => x,
      onInstalled: { addListener() {} },
      onStartup: { addListener() {} },
    },
    alarms: {
      onAlarm: { addListener: (f) => alarms.push(f) },
      get: async () => true,
    },
  },
  fetch: async (url, opt) => {
    const route = url.split("/").pop();
    if (route === "users") {
      assert.equal(opt.credentials, "include");
      assert(!opt.headers.Authorization);
      return new Response(
        JSON.stringify({
          userPresences: [
            {
              userId: 1,
              userPresenceType: 2,
              placeId: 7711635737,
              gameId: "private-instance",
            },
            { userId: 2, userPresenceType: 2 },
            { userId: 3, userPresenceType: 2, universeId: 1 },
          ],
        }),
        { status: roblox },
      );
    }
    assert.equal(opt.credentials, "omit");
    calls.push(JSON.parse(opt.body));
    return Response.json(
      route === "roster" ? { ids: [1, 2, 3, 4], nonce: "nonce" } : { ok: true },
    );
  },
};
for (const file of ["classify", "background"])
  runInNewContext(
    readFileSync(
      new URL("../observer/" + file + ".js", import.meta.url),
      "utf8",
    ),
    context,
  );
storage.token = "test";
for (const code of [200, 401, 500, 429]) {
  roblox = code;
  await alarms[0]({ name: "sync" });
  const res = calls.at(-1);
  assert.equal(
    res.health,
    { 200: "ok", 401: "auth", 500: "error", 429: "limited" }[code],
  );
  if (code === 200) {
    assert.deepEqual(
      Object.values(res.signals).map((x) => x.state),
      ["hamburg", "hidden", "away", "unknown"],
    );
    assert(!JSON.stringify(res).includes("private-instance"));
  }
}
console.log("PASS observer");
