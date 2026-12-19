import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const d = new PGlite();
const sql = (s) => d.exec(s);
const call = async (actor, op, p = {}) =>
  (
    await d.query("select public.eh_api($1,$2,$3) val", [
      actor,
      op,
      JSON.stringify({ key: crypto.randomUUID(), ...p }),
    ])
  ).rows[0].val;
try {
  await sql(
    "create schema storage; create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create role anon;create role authenticated;create role service_role;",
  );
  await sql(fs.readFileSync("../sql/001.sql", "utf8"));
  await sql("create table storage.objects(bucket_id text);");
  for (const name of [
    "002_harden_function_search_paths",
    "003_guard_evidence",
    "004_employee_tools",
    "005_winter_rp",
  ])
    await sql(fs.readFileSync("../sql/" + name + ".sql", "utf8"));
  await sql("set role anon");
  await assert.rejects(call(1, "state"), /permission/);
  await sql(
    "reset role;insert into eh.users(id,roblox,role,faction) values(1,11,'owner',1),(2,22,'player',2);set role service_role",
  );
  await call(1, "cash", { amount: 2000000, note: "seed" });
  await call(1, "bonus", { target: 2, amount: 4000000, note: "test" });
  await assert.rejects(call(2, "withdraw", { amount: 1499999 }));
  let p = { amount: 1500000, key: crypto.randomUUID() };
  await call(2, "withdraw", p);
  await call(2, "withdraw", p);
  await assert.rejects(call(2, "withdraw", { amount: 1500000 }));
  assert.equal((await call(2, "state")).me.available, 2500000);
  await assert.rejects(call(2, "process", { id: 1, decision: "approved" }));
  await call(1, "process", { id: 1, decision: "rejected", note: "test" });
  assert.equal((await call(2, "state")).me.available, 4000000);
  await call(2, "withdraw", { amount: 1500000 });
  let id = (await call(2, "state")).requests[0].id;
  await call(1, "process", { id, decision: "approved" });
  await assert.rejects(call(1, "cash", { amount: -600000, note: "test" }));
  await call(1, "process", { id, decision: "paid" });
  await assert.rejects(call(1, "process", { id, decision: "paid" }));
  assert.equal((await call(2, "state")).me.balance, 2500000);
  await call(2, "start");
  await call(0, "presence", { id: 1, note: "offline" });
  await call(2, "stop", { id: 1, proof: "https://example.com" });
  await call(1, "check", { id: 1, decision: "approved" });
  await call(2, "report", {
    proof: "https://example.com",
    minutes: 30,
    note: "description",
  });
  await call(1, "review", { id: 1, decision: "approved", amount: 100 });
  await call(0, "tick");
  assert.equal((await call(1, "state")).budget.cash, 500000);
  await sql(
    "reset role;update eh.treasury set epoch=now()-interval '193 hours'; update eh.shifts set started=(select epoch from eh.treasury)+interval '191 hours',ended=(select epoch from eh.treasury)+interval '192 hours 30 minutes';set role service_role",
  );
  await call(0, "tick");
  await call(0, "tick");
  assert.equal((await call(2, "state")).me.balance, 2650100);
  await sql(
    "reset role;update eh.treasury set epoch=epoch-interval '192 hours';update eh.shifts set started=started-interval '192 hours',ended=ended-interval '192 hours';set role service_role",
  );
  await call(0, "tick");
  assert.equal((await call(2, "state")).me.balance, 2725100);
  await call(3, "state");
  await call(3, "challenge", { target: 33, note: "hash" });
  await call(3, "verify", { target: 33, note: "hash", name: "tester" });
  await call(1, "staff", { target: 3, id: 1, note: "Officer" });
  assert.equal((await call(3, "state")).me.faction, 1);
  await call(1, "faction", { note: "TEST", amount: 12345 });
  const card = (await call(3, "state")).credential.token;
  assert.equal((await call(0, "card", { token: card })).nick, "tester");
  await assert.rejects(call(3, "access", { target: 3, role: "admin" }));
  await assert.rejects(call(1, "access", { target: 3, role: "owner" }));
  await call(1, "access", { target: 3, role: "admin" });
  await assert.rejects(call(3, "staff", { target: 1, id: 2, note: "no" }));
  await assert.rejects(call(3, "broadcast", { note: "no" }));
  const message = { note: "test", id: 1, key: crypto.randomUUID() };
  assert.equal((await call(1, "broadcast", message)).recipients, 2);
  await call(1, "broadcast", message);
  assert.equal((await call(1, "state")).mailings.length, 1);
  await call(3, "start");
  await sql(
    "reset role;update eh.activity set due=now()-interval '1 minute';set role service_role",
  );
  let job = (await call(0, "tick")).jobs.find((x) => x.prompt);
  await call(0, "sent", { id: job.id });
  assert.equal((await call(3, "state")).prompt.id, job.prompt);
  await assert.rejects(call(2, "confirm_activity", { id: job.prompt }));
  await call(3, "confirm_activity", { id: job.prompt });
  await assert.rejects(call(3, "confirm_activity", { id: job.prompt }));
  await assert.rejects(call(1, "dismiss", { target: 3 }));
  await call(3, "stop", { id: 2, proof: "https://example.com/test" });
  assert.equal((await call(1, "state")).work[0].missed, 0);
  await call(1, "dismiss", { target: 3 });
  assert.equal(await call(0, "card", { token: card }), null);
  assert.equal((await call(3, "state")).me.role, "player");
  assert.equal((await call(1, "state")).chart.length, 8);
  assert.equal((await call(2, "state")).slips[0].salary, 225000);
  const app = {
    id: 1,
    age: 18,
    contact: "https://t.me/username",
    experience: "3 years",
    note: "I like roleplay",
  };
  await call(3, "apply", app);
  await assert.rejects(call(3, "apply", app));
  await call(1, "access", { target: 2, role: "leader" });
  assert.equal((await call(2, "state")).pending, null);
  await assert.rejects(call(2, "decide", { id: 1, decision: "approved" }));
  await call(1, "decide", { id: 1, decision: "rejected", note: "feedback" });
  assert.equal((await call(3, "state")).applications[0].reply, "feedback");
  await call(3, "apply", { ...app, id: 2 });
  assert.equal((await call(2, "state")).pending[0].age, 18);
  await call(2, "decide", { id: 3, decision: "approved" });
  await assert.rejects(call(2, "decide", { id: 3, decision: "approved" }));
  assert.equal((await call(3, "state")).me.faction, 2);
  await call(2, "rankup", { target: 3, id: 2 });
  await call(2, "warn", { target: 3, note: "example" });
  await assert.rejects(call(2, "ban", { target: 3, note: "test" }));
  await call(1, "festive", { decision: "approved" });
  await call(3, "track", { decision: "approved" });
  assert.equal((await call(0, "tick")).watch.length, 1);
  const observe = (note) => call(0, "observe", { target: 3, note });
  await observe("in_game");
  await observe("other");
  assert(
    !((await call(3, "state")).shifts || []).some((x) => x.status === "active"),
  );
  await observe("hamburg");
  await observe("hamburg");
  let current = (await call(3, "state")).shifts[0];
  assert(current.automatic && current.festive);
  assert.equal(current.rate, 225000);
  await call(1, "festive", { decision: "rejected" });
  await observe("offline");
  await sql(
    "reset role;update eh.shifts set started=now()-interval '150 seconds',absent_since=now()-interval '30 seconds' where status='active';set role service_role",
  );
  await observe("offline");
  current = (await call(3, "state")).shifts[0];
  assert.equal(current.status, "evidence");
  assert.equal(Date.parse(current.ended) - Date.parse(current.started), 120000);
  await call(3, "stop", { id: current.id, proof: "https://example.com/image" });
  assert.equal((await call(3, "state")).shifts[0].ended, current.ended);
  await call(2, "check", { id: current.id, decision: "approved" });
  assert.equal((await call(3, "rank")).mine.seconds, 120);
  assert.equal((await call(3, "state")).forecast, 7500);
  const day = (await call(3, "state")).today;
  await call(3, "vacation", {
    id: 2,
    first_day: day,
    last_day: day,
    note: "vacation",
  });
  await call(2, "decide", { id: 4, decision: "approved" });
  await assert.rejects(call(3, "start"));
  await call(1, "ban", { target: 3, note: "test" });
  await assert.rejects(call(3, "state"));
  await call(1, "unban", { target: 3 });
  await sql(
    "reset role;insert into eh.users(id,nick,roblox,balance) select i,'test'||i,i,5000000 from generate_series(100,111)i;set role service_role",
  );
  const ranking = await call(3, "rank");
  assert.equal(ranking.money.length, 10);
  assert(ranking.mine.money_rank > 10);
  await assert.rejects(sql("select * from eh.snapshots"));
  await sql(
    "reset role;update eh.reports set ts=now() where uid=2;set role service_role",
  );
  await call(2, "claim", { id: 2 });
  await assert.rejects(call(2, "claim", { id: 2 }));
  await assert.rejects(call(3, "claim", { id: 1 }));
  await sql("reset role;select eh.snapshot_daily();select eh.snapshot_daily()");
  assert.equal(
    (await d.query("select count(*) n from eh.snapshots")).rows[0].n,
    1,
  );
  await sql(fs.readFileSync("../sql/006_automatic_sessions.sql", "utf8"));
  await sql("set role service_role");
  const device = "d".repeat(64),
    pairing = "e".repeat(64);
  for (const name of [
    "start",
    "stop",
    "track",
    "observe",
    "presence",
    "confirm_activity",
  ])
    await assert.rejects(call(2, name));
  await assert.rejects(call(2, "pair_device", { pairing }));
  await assert.rejects(call(2, "sample", { device }));
  await assert.rejects(sql("select * from eh.observer"));
  assert.equal((await call(1, "state")).monitor.status, "unpaired");
  await call(1, "pair_device", { pairing });
  await assert.rejects(call(0, "enroll", { pairing: "wrong", device }));
  await call(0, "enroll", { pairing, device });
  await assert.rejects(call(0, "enroll", { pairing, device }));
  await assert.rejects(call(0, "roster", { device: "wrong" }));
  const batch = async (state, health = "ok", instance = "a") => {
    await sql(
      "reset role;update eh.observer set issued=null;set role service_role",
    );
    const { nonce, ids } = await call(0, "roster", { device });
    assert(ids.includes(11));
    const sample = {
      device,
      nonce,
      health,
      signals: { 11: { state, instance } },
    };
    await call(0, "sample", sample);
    await assert.rejects(call(0, "sample", sample));
  };
  await batch("away");
  assert.equal((await call(1, "state")).monitor.status, "away");
  await batch("hamburg");
  await batch("hamburg");
  assert.equal((await call(1, "state")).shifts.length, 1);
  await sql(
    "reset role;update eh.shifts set started=date_trunc('second',now())-interval '120 seconds',checked=date_trunc('second',now()) where uid=1;set role service_role",
  );
  let live = await call(1, "state");
  assert.equal(live.ranking.mine.seconds, 120);
  assert.equal(live.shifts[0].seconds, 120);
  assert.equal(live.forecast, 6667);
  await batch("away");
  live = await call(1, "state");
  assert.equal(live.shifts[0].status, "approved");
  assert(live.shifts[0].seconds >= 120);
  assert.equal(live.shifts[0].seconds, live.ranking.mine.seconds);
  assert.equal(live.shifts[0].earned, live.forecast);
  await batch("hamburg");
  await batch("hamburg", "ok", "b");
  assert.equal((await call(1, "state")).shifts.length, 3);
  await batch("unknown", "auth");
  live = await call(1, "state");
  assert.equal(live.monitor.status, "auth");
  assert(live.forecast >= 6667);
  await batch("hidden");
  assert.equal((await call(1, "state")).monitor.status, "hidden");
  await batch("hamburg");
  await sql(
    "reset role;update eh.shifts set started=now()-interval '210 seconds',checked=now()-interval '90 seconds' where status='active';set role service_role",
  );
  await call(0, "tick");
  live = await call(1, "state");
  assert.equal(live.shifts.at(-1).seconds, 120);
  assert.equal(live.shifts.at(-1).status, "approved");
  await call(1, "revoke_device");
  await assert.rejects(call(0, "roster", { device }));
  await sql(
    "reset role;update eh.treasury set epoch=now()-interval '193 hours';update eh.shifts set started=started-interval '2 hours',ended=ended-interval '2 hours' where uid=1;set role service_role",
  );
  await call(0, "tick");
  assert.equal((await call(1, "state")).me.balance, live.forecast);
  await call(0, "tick");
  assert.equal((await call(1, "state")).me.balance, live.forecast);
  await sql("reset role");
  await sql(fs.readFileSync("../sql/007_cloud_observer.sql", "utf8"));
  await sql("set role service_role");
  assert.equal((await call(1, "state")).monitor.status, "setup");
  for (const name of [
    "roster",
    "sample",
    "enroll",
    "cloud_roster",
    "cloud_status",
    "cloud_sample",
    "pair_device",
  ])
    await assert.rejects(call(1, name));
  await assert.rejects(call(0, "roster", { device }));
  const next = await call(0, "cloud_roster");
  const packet = {
    nonce: next.nonce,
    account: 345,
    health: "ok",
    signals: { 11: { state: "hamburg" } },
  };
  await call(0, "cloud_sample", packet);
  await assert.rejects(call(0, "cloud_sample", packet));
  assert.equal((await call(1, "state")).monitor.status, "hamburg");
  assert.equal((await call(1, "state")).monitor.account, 345);
  assert.equal((await call(2, "state")).monitor.account, null);
  await call(0, "cloud_status", { health: "auth" });
  assert.equal((await call(1, "state")).monitor.status, "auth");
  assert.equal((await call(1, "state")).shifts[0].status, "approved");
  await sql("reset role");
  for (const migration of ["008_observer_singleton", "009_faction_directory"])
    await sql(fs.readFileSync("../sql/" + migration + ".sql", "utf8"));
  await sql(
    "insert into eh.users(id,roblox,nick) values (41,4141,'Patrol'),(42,4242,'Scout');set role service_role",
  );
  await call(1, "staff", { target: 41, id: 4, note: "Начальник" });
  await call(1, "access", { target: 41, role: "leader" });
  const directory = (await call(42, "state")).factions;
  assert.deepEqual(directory.find((x) => x.id === 4).leaders, [
    { nick: "Patrol", roblox: 4141 },
  ]);
  await call(42, "apply", { ...app, id: 4 });
  const pendingId = async () =>
    (await call(42, "state")).applications.find((x) => x.status === "pending")
      .id;
  let form = await pendingId();
  await assert.rejects(call(41, "cancel_form", { id: form }));
  await call(42, "cancel_form", { id: form });
  await assert.rejects(call(41, "decide", { id: form, decision: "approved" }));
  await call(42, "apply", { ...app, id: 4 });
  await call(41, "decide", { id: await pendingId(), decision: "approved" });
  assert.equal((await call(42, "state")).me.faction, 4);
  await assert.rejects(call(41, "apply", app));
  await call(42, "apply", app);
  form = await pendingId();
  assert.equal((await call(42, "state")).me.faction, 4);
  await assert.rejects(call(41, "decide", { id: form, decision: "approved" }));
  await call(1, "decide", { id: form, decision: "approved" });
  assert.equal((await call(42, "state")).me.faction, 1);
  assert.equal((await call(42, "state")).credential.position, "Курсант");
  await call(1, "festive", { decision: "approved" });
  {
    await call(1, "cash", { amount: 100, note: "test" });
    await sql("reset role");
    await sql(fs.readFileSync("../sql/010_tracker_links.sql", "utf8"));
    await sql("set role authenticated");
    await assert.rejects(sql("select * from eh.tracker_links"), /permission/);
    await assert.rejects(call(1, "state"), /permission/);
    await sql("reset role;set role service_role");
    const claim = async (uid, rid) => {
      await call(uid, "state");
      await call(uid, "challenge", { target: rid, note: "abc" });
      return (
        await call(uid, "verify", {
          target: rid,
          note: "abc",
          name: "Snow" + uid,
        })
      ).id;
    };
    const id = await claim(50, 5050);
    assert.equal((await call(50, "state")).link.stage, "waiting");
    await assert.rejects(call(50, "search_people", { note: "Snow" }));
    await assert.rejects(call(50, "link_poll"));
    assert.equal((await call(0, "link_poll")).pending[0].rid, 5050);
    const sample = (relation) =>
      call(0, "link_sample", {
        health: "ok",
        rows: [{ id, rid: 5050, relation }],
      });
    const approve = {
      id,
      target: 5050,
      decision: "approved",
      relation: "friends",
    };
    for (const relation of ["other", "friends"]) {
      await sample(relation);
      await assert.rejects(call(1, "link_decide", approve));
    }
    await sample("incoming");
    assert.equal((await call(1, "state")).links[0].stage, "review");
    await assert.rejects(call(41, "link_check", { id }));
    assert.equal((await call(1, "link_check", { id })).rid, 5050);
    await assert.rejects(call(1, "link_decide", { ...approve, target: 123 }));
    await sample("friends");
    await call(1, "link_decide", approve);
    await assert.rejects(call(1, "link_decide", approve));
    assert.equal((await call(50, "state")).me.nick, "Snow50");
    await assert.rejects(claim(51, 5050));
    const rejectId = await claim(51, 5151);
    await call(1, "link_decide", {
      id: rejectId,
      decision: "rejected",
      note: "test",
    });
    assert.equal((await call(51, "state")).link.reply, "test");
    await call(51, "link_cancel", { id: await claim(51, 5151) });
    const count = async () =>
      (await call(50, "state")).factions.find((x) => x.id === 4).total;
    const before = await count();
    await call(50, "apply", { ...app, id: 4 });
    await call(41, "decide", {
      id: (await call(50, "state")).applications[0].id,
      decision: "approved",
    });
    assert.equal(await count(), before + 1);
    const who = async () =>
      (await call(42, "search_people", { note: "snow50" })).people[0];
    assert.equal((await who()).status, "staff");
    assert.equal((await who()).position, "Курсант");
    await call(1, "dismiss", { target: 50, note: "test" });
    assert.equal(await count(), before);
    assert.equal((await who()).status, "free");
    await sql(
      "reset role;insert into eh.users(id,roblox,role) values(56,5656,'admin');set role service_role",
    );
    await call(50, "apply", { ...app, id: 4 });
    const pendingAdmin = (await call(56, "state")).pending.find(
      (x) => x.nick === "Snow50",
    );
    await call(56, "decide", { id: pendingAdmin.id, decision: "approved" });
    assert.equal(await count(), before + 1);
  }
  {
    await sql("reset role");
    await sql(fs.readFileSync("../sql/011_attendance_guards.sql", "utf8"));
    await sql("set role service_role");
    for (const op of [
      "cloud_sample",
      "cloud_roster",
      "cloud_status",
      "tick",
      "link_sample",
      "start",
      "stop",
    ])
      await assert.rejects(call(50, op));
    await assert.rejects(call(0, "cloud_sample", { account: 123 }));
    await assert.rejects(
      call(1, "process", { decision: "rejected", id: 2 }),
      /причину/,
    );
    const ping = async (state) => {
      await sql(
        "reset role;update eh.observer set issued=null where singleton;set role service_role",
      );
      const roster = await call(0, "cloud_roster");
      assert(roster.ids.includes(5050));
      const data = {
        nonce: roster.nonce,
        account: 12214958913,
        health: "ok",
        signals: { 5050: { state } },
      };
      await call(0, "cloud_sample", data);
      await assert.rejects(call(0, "cloud_sample", data));
    };
    await ping("hamburg");
    await sql(
      "reset role;update eh.shifts set started=now()-interval '12 hours 1 second',checked=now()-interval '20 seconds' where uid=50 and status='active';set role service_role",
    );
    await ping("hamburg");
    const status = async () => (await call(50, "state")).monitor.status;
    assert.equal(await status(), "rest");
    await ping("unknown");
    await ping("hamburg");
    assert.equal(await status(), "rest");
    assert(
      !(await call(50, "state")).shifts.some((x) => x.status === "active"),
    );
    await ping("away");
    await ping("hamburg");
    assert.equal(await status(), "hamburg");
    await ping("not_friends");
    assert.equal(await status(), "not_friends");
    assert(
      !(await call(50, "state")).shifts.some((x) => x.status === "active"),
    );
  }
  {
    await sql("reset role");
    await sql(fs.readFileSync("../sql/012_owner_review.sql", "utf8"));
    await sql("set role service_role");
    await call(0, "link_sample", { health: "setup", rows: [] });
    const make = async (uid) => {
      await call(uid, "state");
      await call(uid, "challenge", { target: uid * 100, note: "proof" });
      return (
        await call(uid, "verify", {
          target: uid * 100,
          note: "proof",
          name: "Ice" + uid,
        })
      ).id;
    };
    const id = await make(80),
      req = { id, note: "8000" };
    assert.equal((await call(1, "state")).ownerReview, true);
    assert.equal((await call(56, "state")).ownerReview, undefined);
    for (const uid of [0, 80, 56, 41]) {
      await assert.rejects(call(uid, "owner_received", req));
      await assert.rejects(call(uid, "owner_connect", req));
    }
    await assert.rejects(call(1, "owner_connect", req));
    await assert.rejects(call(1, "owner_received", { id, note: "8100" }));
    await call(1, "owner_received", req);
    assert((await call(80, "state")).link.ownerSeen);
    assert((await call(1, "state")).links.find((x) => x.id === id).ownerSeen);
    await assert.rejects(call(1, "owner_received", req));
    await assert.rejects(call(1, "owner_connect", { id, note: "8100" }));
    await assert.rejects(call(56, "owner_connect", req));
    await call(0, "link_sample", { health: "ok", rows: [] });
    await assert.rejects(call(1, "owner_connect", req));
    await call(0, "link_sample", { health: "setup", rows: [] });
    await call(1, "owner_connect", req);
    await assert.rejects(call(1, "owner_connect", req));
    const player = await call(80, "state");
    assert.equal(player.me.roblox, 8000);
    assert.equal(player.me.balance, 0);
    assert.equal(player.shifts.length, 0);
    assert.equal(
      (await call(1, "state")).audit.filter(
        (x) => x.data.roblox === 8000 && x.action.startsWith("owner_"),
      ).length,
      2,
    );
    const cancel = { id: await make(81), note: "8100" };
    await call(1, "owner_received", cancel);
    await call(81, "link_cancel", { id: cancel.id });
    await assert.rejects(call(1, "owner_connect", cancel));
    const expiry = { id: await make(82), note: "8200" };
    await sql(
      "reset role;update eh.tracker_links set created=now()-interval '49 hours' where uid=82;set role service_role",
    );
    await assert.rejects(call(1, "owner_received", expiry));
    await sql("reset role;set role authenticated");
    await assert.rejects(call(1, "owner_connect", req), /permission/);
    await assert.rejects(sql("select * from eh.tracker_links"), /permission/);
  }
  await sql("reset role");
  await sql(fs.readFileSync("../sql/013_signed_roster.sql", "utf8"));
  const submit = (p) =>
    d.query("select public.eh_roster_sample($1)", [JSON.stringify(p)]);
  for (const role of ["anon", "authenticated"]) {
    await sql("reset role; set role " + role);
    await assert.rejects(submit({}), /permission/);
  }
  async function fresh() {
    await sql(
      "reset role;update eh.observer set issued=null where singleton;set role service_role",
    );
    return (await call(0, "cloud_roster")).nonce;
  }
  const sample = {
    nonce: await fresh(),
    present: [5050],
    stamp: Math.floor(Date.now() / 1000) - 10,
    instance: "a".repeat(64),
  };
  await assert.rejects(submit({ ...sample, stamp: sample.stamp - 90 }));
  await assert.rejects(submit({ ...sample, present: [9999999] }));
  await assert.rejects(submit({ ...sample, nonce: crypto.randomUUID() }));
  await submit(sample);
  assert.equal((await call(50, "state")).monitor.status, "hamburg");
  assert.equal((await call(1, "state")).monitor.account, null);
  await assert.rejects(submit({ ...sample, stamp: sample.stamp + 1 }));
  sample.nonce = await fresh();
  await assert.rejects(submit(sample));
  await sql(
    "reset role;update eh.shifts set started=date_trunc('second',now())-interval '2 minutes' where uid=50 and status='active';set role service_role",
  );
  await submit({ ...sample, present: [], stamp: sample.stamp + 2 });
  const ended = await call(50, "state");
  assert.equal(ended.monitor.status, "away");
  assert(
    ended.shifts.some(
      (s) => s.status === "approved" && s.seconds >= 120 && s.earned > 0,
    ),
  );
  await sql("reset role");
  await sql(fs.readFileSync("../sql/014_shift_limits.sql", "utf8"));
  await sql("set role authenticated");
  await assert.rejects(sql("select eh.expire_sessions()"), /permission/);
  await sql("reset role;set role service_role");
  await submit({ ...sample, nonce: await fresh(), stamp: sample.stamp + 3 });
  const advance = async (seconds, lag = 5) => {
    await sql(
      `reset role;update eh.shifts set started=date_trunc('second',now())-interval '${seconds} seconds',checked=date_trunc('second',now())-interval '${lag} seconds' where uid=50 and status='active';set role service_role`,
    );
    await call(0, "tick");
  };
  async function warnings() {
    await sql("reset role");
    const result = (
      await d.query(
        "select sent,msg from eh.jobs where limit_shift is not null and uid=50",
      )
    ).rows;
    await sql("set role service_role");
    return result;
  }
  await advance(41000);
  assert.equal((await warnings()).length, 0);
  await advance(41401);
  await call(0, "tick");
  const notices = await warnings();
  assert.equal(notices.length, 1);
  assert.equal(notices[0].sent, false);
  assert.match(notices[0].msg, /12 часов/);
  await advance(43205);
  assert.equal((await warnings())[0].sent, true);
  const closed = (await call(50, "state")).shifts;
  assert(
    closed.some(
      (x) =>
        x.status === "approved" &&
        Date.parse(x.ended) - Date.parse(x.started) === 43200000 &&
        x.seconds < 43200 &&
        x.seconds > 0 &&
        x.note?.includes("лимит"),
    ),
  );
  assert(!closed.some((x) => x.status === "active"));
  await submit({
    ...sample,
    nonce: await fresh(),
    present: [],
    stamp: sample.stamp + 4,
  });
  await submit({ ...sample, nonce: await fresh(), stamp: sample.stamp + 5 });
  await advance(240, 120);
  assert(
    (await call(50, "state")).shifts.some(
      (x) => x.seconds === 120 && x.note?.includes("Связь"),
    ),
  );
  await sql("reset role");
  await sql(fs.readFileSync("../sql/015_member_access.sql", "utf8"));
  await sql(`insert into eh.users(id,roblox,nick,role,balance,faction) values
    (301,3010,'Applicant','player',2000000,null),(302,3020,'Chief','leader',0,2),
    (303,3030,'Other','leader',0,1),(304,null,'Unverified','player',2000000,null)`);
  for (const role of ["anon", "authenticated"]) {
    await sql("reset role;set role " + role);
    await assert.rejects(
      call(301, "withdraw", { amount: 1500000 }),
      /permission/,
    );
    await assert.rejects(
      sql("update eh.users set faction=2 where id=301"),
      /permission/,
    );
    await assert.rejects(
      sql("insert into eh.ledger(uid,amount) values(301,1)"),
      /permission/,
    );
  }
  await sql("reset role;set role service_role");
  const report = {
    note: "Completed patrol",
    proof: "https://example.org/a",
    minutes: 60,
  };
  const withdraw = { amount: 1500000 };
  assert.equal((await call(301, "state")).me.member, false);
  await assert.rejects(call(304, "apply", app));
  await assert.rejects(call(301, "apply", { ...app, roblox: 9999 }));
  await assert.rejects(
    call(301, "staff", { target: 301, id: 2, note: "fake" }),
  );
  await assert.rejects(call(301, "withdraw", withdraw));
  await assert.rejects(call(301, "report", report));
  await assert.rejects(
    call(1, "bonus", { target: 301, note: "test", amount: 100 }),
  );
  await call(301, "apply", { ...app, id: 2 });
  const formId = (await call(301, "state")).applications[0].id;
  assert(
    (await call(302, "state")).pending.some(
      (x) => x.id === formId && x.roblox === 3010,
    ),
  );
  const accept = { id: formId, decision: "approved" };
  await assert.rejects(call(301, "withdraw", withdraw));
  await assert.rejects(call(303, "decide", accept));
  await assert.rejects(
    call(302, "decide", { id: formId, decision: "rejected" }),
  );
  await call(302, "decide", accept);
  assert.equal((await call(301, "state")).me.member, true);
  await call(301, "report", report);
  const review = {
    id: (await call(301, "state")).reports[0].id,
    decision: "approved",
    amount: 100,
  };
  await assert.rejects(call(301, "review", review));
  await assert.rejects(call(303, "review", review));
  await assert.rejects(call(302, "review", { ...review, amount: 999999999 }));
  await call(302, "review", review);
  await assert.rejects(call(302, "review", review));
  assert.equal((await call(301, "state")).me.balance, 2000100);
  await call(301, "withdraw", withdraw);
  const payment = (await call(301, "state")).requests[0];
  await call(1, "dismiss", { target: 301 });
  await assert.rejects(
    call(1, "process", { id: payment.id, decision: "approved" }),
    /приостановлена/,
  );
  await call(1, "process", {
    id: payment.id,
    decision: "rejected",
    note: "Dismissed",
  });
  assert.equal((await call(301, "state")).me.available, 2000100);
  await sql(`reset role;
   update eh.treasury set festive=false where id=1;
   insert into eh.shifts(uid,faction,started,ended,checked,status,rate,automatic)
   values(301,2,now()-interval '4 hours',now()-interval '3 hours',now()-interval '3 hours','approved',120000,true);
   set role service_role`);
  await call(0, "tick");
  assert.equal((await call(301, "state")).me.balance, 2000100);
  await call(301, "apply", { ...app, id: 2 });
  const newId = (await call(301, "state")).applications[0].id;
  await call(1, "decide", { id: newId, decision: "approved" });
  await call(0, "tick");
  await call(0, "tick");
  assert.equal((await call(301, "state")).me.balance, 2120100);
  await sql("reset role");
  await sql(fs.readFileSync("../sql/016_security.sql", "utf8"));
  await sql(fs.readFileSync("../sql/017_guard_policies.sql", "utf8"));
  await sql("set role authenticated");
  await assert.rejects(sql("update eh.guard set paused=true"), /permission/);
  await sql("reset role;set role service_role");
  await assert.rejects(call(302, "security"), /владелец/);
  const guard = await call(1, "security");
  assert(guard.intact && !guard.paused && guard.rlsIssues === 0);
  const reason = { id: guard.revision, note: "routine test" };
  await assert.rejects(call(301, "pause", reason), /владелец/);
  await call(1, "pause", reason);
  await assert.rejects(call(301, "withdraw", withdraw), /приостановлены/);
  await assert.rejects(
    call(1, "cash", { amount: 100, note: "test" }),
    /приостановлены/,
  );
  await call(0, "tick");
  assert((await call(301, "state")).paused);
  await assert.rejects(call(1, "resume", reason), /изменилось/);
  await call(1, "resume", { ...reason, id: guard.revision + 1 });
  const proof = {
    ...report,
    key: crypto.randomUUID(),
    proof: "https://example.org/new",
  };
  await call(301, "report", proof);
  await call(301, "report", proof);
  await assert.rejects(
    call(301, "report", { ...report, proof: proof.proof + "#x" }),
    /уже/,
  );
  await sql(
    "reset role;insert into eh.leader_spend values(302,(now() at time zone 'UTC')::date,1499999);set role service_role",
  );
  const pending = (await call(301, "state")).reports[0].id;
  await assert.rejects(
    call(302, "review", { ...review, id: pending }),
    /Лимит/,
  );
  await call(302, "review", { ...review, id: pending, amount: 1 });
  assert.equal((await call(301, "state")).me.balance, 2120101);
  await call(301, "withdraw", withdraw);
  const mismatch = (await call(301, "state")).requests[0];
  await assert.rejects(
    call(1, "process", { id: mismatch.id, decision: "approved" }),
    /сверки/,
  );
  await call(1, "process", {
    id: mismatch.id,
    decision: "rejected",
    note: "unreconciled",
  });
  await sql("reset role");
  await sql(fs.readFileSync("../sql/018_operations.sql", "utf8"));
  await sql("set role authenticated");
  await assert.rejects(sql("select * from eh.appeals"), /permission/);
  await sql("reset role;set role service_role");
  const mode = {
    id: (await call(1, "security")).revision,
    decision: "approved",
    note: "routine maintenance",
  };
  await assert.rejects(call(302, "maintenance", mode));
  await call(1, "maintenance", mode);
  assert((await call(301, "state")).maintenance);
  await assert.rejects(call(301, "withdraw", withdraw), /Технические/);
  await call(0, "tick");
  await call(1, "maintenance", {
    ...mode,
    id: mode.id + 1,
    decision: "rejected",
  });
  await call(302, "warn", { target: 301, note: "Routine warning" });
  let profile = await call(301, "state");
  assert(profile.career && !profile.flows && !profile.appeals);
  assert((await call(1, "state")).flows);
  await call(301, "seen", { target: profile.notices[0].id });
  assert((await call(301, "state")).notices[0].seen_at);
  const a = { id: profile.discipline[0].id, note: "Please check the incident" };
  await assert.rejects(call(303, "appeal", a));
  await call(301, "appeal", a);
  await assert.rejects(call(301, "appeal", a));
  const ruling = { ...a, decision: "approved" };
  await assert.rejects(call(302, "rule_appeal", ruling));
  await call(1, "rule_appeal", ruling);
  await assert.rejects(call(1, "rule_appeal", ruling));
  assert(!(await call(1, "state")).roster.find((x) => x.id === 301).warnings);
  await call(1, "ban", { target: 301, note: "Temporary suspension" });
  const restricted = await call(301, "state");
  assert(restricted.restricted && !restricted.me && !restricted.budget);
  await assert.rejects(call(301, "report", report));
  await call(301, "appeal", { ...a, id: restricted.discipline[0].id });
  await call(1, "rule_appeal", { ...ruling, id: restricted.discipline[0].id });
  assert((await call(301, "state")).me.member);
  await call(1, "ban", { target: 301, note: "first incident" });
  const earlier = (await call(301, "state")).discipline[0].id;
  await call(301, "appeal", { ...a, id: earlier });
  await call(1, "unban", { target: 301 });
  await call(1, "ban", { target: 301, note: "different incident" });
  await call(1, "rule_appeal", { ...ruling, id: earlier });
  assert((await call(301, "state")).restricted);
  await sql("reset role");
  await sql(fs.readFileSync("../sql/020_opening_entries.sql", "utf8"));
  const before = await call(1, "state");
  await sql(
    "insert into eh.ledger(uid,amount,reason,ref) values(1,150000000,'Initial balance','opening:1')",
  );
  const after = await call(1, "state");
  assert.equal(after.stats.earned, before.stats.earned);
  assert.deepEqual(after.slips, before.slips);
  assert.equal(after.me.balance, before.me.balance);
  console.log("PASS");
} catch (e) {
  console.error(e.stack, e.where, e.position, e.internalQuery);
  process.exitCode = 1;
}
await d.close();
