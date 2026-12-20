const assert = require("node:assert/strict");
const {createHash} = require("node:crypto");
const {readFileSync} = require("node:fs");
const {test} = require("node:test");
const vm = require("node:vm");
const source = readFileSync(__dirname + "/../src/slot_account.js", "utf8");

function session(id, info) {
    const settings = {paneltype: "PopupSettings", IsValid: () => true};
    const local = {id: "AMKLocalAccount", paneltype: "CitadelUserName",
        IsValid: () => true, GetParent: () => settings, accountid: id};
    settings.Children = () => [local];
    const context = info ? {Game: {GetLocalPlayerInfo: () => info}} : {};
    const read = vm.runInNewContext('"use strict";\n' + source + '\nmemoryAccount', context);
    return {local, settings, read, context, token: () => read(settings)};
}

function expected(id) {
    return createHash("sha256").update("amk.slot-memory.account.v1:" + id).digest("hex").slice(0, 32);
}

test("J53 local account namespace matches Node for canonical decimal inputs of every length", () => {
    const u = session();
    for (const id of [1, 42, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 0xfffffffe]) {
        u.local.accountid = id;
        assert.equal(u.token(), expected(id));
        u.local.accountid = String(id);
        assert.equal(u.token(), expected(id));
    }
});

test("J53 checks the current account again without retaining a previous player's namespace", () => {
    const u = session(42);
    const first = u.token();
    u.local.accountid = 43;
    assert.notEqual(first, u.token());
    u.local.accountid = undefined;
    assert.equal(u.token(), "");
    u.local.accountid = "42";
    assert.equal(u.token(), first);
    assert.equal(session(42).token(), first);
});

test("J53 never derives identity from a display name, local player index or unresolved ID", () => {
    const u = session(undefined, {player_id: 42, player_name: "42"});
    u.local.text = "42";
    u.context.Game.GetLocalPlayerID = () => 42;
    for (const value of [undefined, null, "", "local", true, false, {}, [42], 0, -1, 0xffffffff,
            "4294967296", Number.MAX_SAFE_INTEGER, "0", "042", " 42", "42 ", "42\n", "+42",
            NaN, Infinity, 42.5, "4e1", "4.2", "0x2a", "somebody", "1".repeat(200)]) {
        u.local.accountid = value;
        assert.equal(u.token(), "");
    }
});

test("J53 rejects stale, unrelated or inaccessible Settings anchors", () => {
    const u = session(42);
    u.settings.paneltype = "ProfileCard";
    assert.equal(u.token(), "");
    u.settings.paneltype = "PopupSettings";
    u.local.paneltype = "Label";
    assert.equal(u.token(), "");
    u.local.paneltype = "CitadelUserName";
    u.local.IsValid = () => false;
    assert.equal(u.token(), "");
    u.local.IsValid = () => true;
    Object.defineProperty(u.local, "accountid", {get() { throw Error("unavailable"); }});
    assert.equal(u.token(), "");
    u.settings.Children = () => [];
    assert.equal(u.token(), "");
});

test("J53 reads only the unique local anchor of the supplied Settings instance", () => {
    const old = session(42);
    const current = session(43);
    const top = {FindChildTraverse: () => old.local};
    current.settings.GetParent = () => top;
    current.settings.FindChildTraverse = () => old.local;
    assert.equal(current.read(top), "");
    assert.equal(current.token(), expected(43));
    current.settings.Children = () => [current.local, {...current.local}];
    assert.equal(current.token(), "");
    current.settings.Children = () => [old.local];
    assert.equal(current.token(), "");
    current.settings.Children = () => [current.local];
    current.settings.IsValid = () => false;
    assert.equal(current.token(), "");
});

test("J53 rejects a control reparented during the local account read", () => {
    const previous = session(42), next = session(43);
    Object.defineProperty(previous.local, "accountid", {get() {
        previous.local.GetParent = () => next.settings;
        return 42;
    }});
    assert.equal(previous.token(), "");
});

test("J53 optional local information must agree with Settings and preserve exact ID precision", () => {
    const base = 76561197960265728n;
    const info = {account_id: 42, accountid: "42", player_steamid: String(base + 42n)};
    const u = session(42, info);
    assert.equal(u.token(), expected(42));
    for (const id of [Number(base + 42n), "42", String(base + 43n), String(base), String(base + 0x100000000n)]) {
        info.player_steamid = id;
        assert.equal(u.token(), "");
    }
    delete info.player_steamid;
    info.account_id = 43;
    assert.equal(u.token(), "");
    assert.equal(session("local", {account_id: 42}).token(), expected(42));
    assert.equal(session(undefined, {player_steamid: String(base + 42n)}).token(), expected(42));
    u.context.Game.GetLocalPlayerInfo = () => { throw Error("unavailable"); };
    assert.equal(u.token(), "");
});
