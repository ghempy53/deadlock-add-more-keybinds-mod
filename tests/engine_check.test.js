const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const {Panel, read} = require("./panorama.js");

const script = read("engine_check.js");
const query = "key_findbinding +in_mantle";
const keyRow = name => '[Console] [Player 0] : "' + name + '" = "+in_mantle"';
const reply = (...keys) => keys.map(keyRow).join("\r\n");

// A new, isolated receiver. Only the simulated transport below can supply
// output. Exposing this data in a live Windows client remains unverified.
function trial({lookup = () => reply("i", "l"), deliver, prepare, visible = true,
                localize, factory, scheduled, stopOnQuery, events} = {}) {
    const jobs = [], logs = [], commands = [], made = [];
    const root = new Panel("Hud"), settings = new Panel("PopupSettings", root);
    const actual = new Panel("ConsoleText", root);
    let foreignReads = 0;
    Object.defineProperty(actual, "text", {get() { foreignReads++; throw Error("F7"); }});
    settings.SetAttributeString("amk_jump_keys", "b|v");
    settings.SetHasClass("SettingsPopupVisible", visible);
    let output, host, label, queries = 0, listener, postTarget, removed;
    const $ = {
        ...events && {
            RegisterEventHandler(event, node, fn) {
                if (events === "failed") throw Error("unsupported");
                listener = fn;
                postTarget = [event, node];
                return events === "handle" ? 7 : undefined;
            },
            UnregisterEventHandler(event, node, handle) {
                removed = [event, node, handle];
            }
        },
        GetContextPanel: () => settings,
        Localize: localize || (value => value),
        Schedule(delay, job) {
            scheduled?.(delay, jobs, commands);
            jobs.push(job);
        },
        Msg(message) { logs.push(message); },
        CreatePanel(type, parent, id, props) {
            made.push(type);
            assert.ok(!["ConsoleInput", "EngineConsole", "Console"].includes(type));
            assert.equal(props.acceptsfocus, "false");
            assert.equal(props.hittest, "false");
            assert.equal(props.hittestchildren, "false");
            const p = new Panel(id, parent);
            p.paneltype = type;
            if (type === "Panel") host = p;
            if (type === "Label") label = p;
            if (type === "ConsoleText") {
                assert.equal(props.AllowOversized, "1");
                output = p;
                prepare?.(output, label);
            }
            return factory ? factory(type, p) : p;
        },
        DispatchEvent(name, command) {
            commands.push(command);
            assert.equal(name, "CitadelConCommand");
            assert.ok(command === query || /^echo AMK40_\d+_\d+_(READY|[12]_(BEGIN|END))$/.test(command));
            assert.equal(host.style.opacity, "0");
            assert.equal(host.style.ignoreParentFlow, "true");
            assert.equal(host.enabled, false);
            assert.equal(output.enabled, false);
            const data = command === query ? lookup(++queries) : "[Console] " + command.slice(5);
            if (deliver) deliver(output, data, command, queries, listener);
            else output.text += data + "\r\n";
            if (stopOnQuery && command === query) settings.AddClass("Hidden");
            return true;
        }
    };
    const advance = () => jobs.shift()();
    const drain = () => {
        for (let i = 0; jobs.length && i < 310; i++) advance();
        assert.equal(jobs.length, 0);
        if (events && events !== "failed") {
            assert.deepEqual(postTarget, ["PostConsoleText", output]);
            assert.deepEqual(removed, [...postTarget, events === "handle" ? 7 : listener]);
            listener("private after close");
        }
        assert.equal(foreignReads, 0);
        assert.equal(settings.GetAttributeString("amk_jump_keys", ""), "b|v");
        assert.equal(settings.children.length, 0);
        assert.equal(root.children.length, 2);
        assert.doesNotMatch(logs.join("\n"), /AMK40_|[Pp]rivate|\[Player|\+in_mantle/);
        assert.ok(logs.length <= 1);
        return logs[0];
    };
    vm.runInNewContext(script, {$}, {timeout: 500});
    return {advance, drain, commands, settings, made, logs,
        get output() { return output; }, get count() { return queries; }};
}

function child(node, value) {
    const wrapper = new Panel("Line", node);
    const label = new Panel("Text", wrapper);
    label.paneltype = "Label";
    label.text = value;
}

test("J40 runs on visible Settings only and calibrates before either lookup", () => {
    const t = trial({visible:false});
    t.advance();
    assert.deepEqual(t.made, []);
    t.settings.AddClass("SettingsPopupVisible");
    t.advance();
    assert.deepEqual(t.made, ["Panel","Label","ConsoleText"]);
    assert.deepEqual(t.commands, []);
    t.advance();
    assert.equal(t.commands.length, 1);
    assert.match(t.commands[0], /_READY$/);
    assert.match(t.drain(), /self=marker labels=empty .*result=repeat-keys=i,l /);
    assert.equal(t.count, 2);
    assert.equal(t.commands.length, 7);
    assert.notEqual(t.commands[1], t.commands[4]);
});

test("J40 same script takes player-specific keys and scancodes, never a fixed I/L answer", () => {
    for (const [first, second, expected] of [
        [["scancode12", "scancode15"], ["l", "i"], "i,l"],
        [["B", "V"], ["scancode25", "scancode5"], "b,v"],
        [["mwheelup"], ["MWHEELUP"], "mwheelup"],
        [["mouse3", "backspace"], ["scancode42","mouse3"], "backspace,mouse3"],
        [["scancode39","scancode30"], ["1","0"], "0,1"],
        [["Spacebar","J"], ["scancode13","scancode44"], "j,space"]
    ]) {
        const t = trial({lookup: n => reply(...(n === 1 ? first : second))});
        assert.ok(t.drain().includes("result=repeat-keys=" + expected + " "));
        assert.equal(t.count, 2);
    }
});

test("J40 reads an independent stream of new label children even without self text", () => {
    const t = trial({prepare(o) {
        delete o.text;
        o.contentheight = 0;
        o.Children = null;
        o.GetChildCount = () => o.children.length;
    }, deliver(o, data) {
        for (const line of data.split("\r\n")) child(o, "\u001b[32m" + line + "\u001b[0m");
        o.contentheight += 12;
    }});
    assert.match(t.drain(), /self=unavailable labels=marker .*children=2 labelCount=1 height=0\/12 result=repeat-keys=i,l/);
});

test("J40 accepts fresh targeted posts without any readable display text and detaches on completion", () => {
    for (const events of ["handle", "callback"]) {
        const t = trial({events, deliver(o, data, command, count, listener) {
            listener("private metadata", data);
        }});
        assert.match(t.drain(), /self=empty labels=empty posts=marker .*result=repeat-keys=i,l/);
        assert.equal(t.count, 2);
    }
    assert.match(trial({events:"failed"}).drain(), /posts=unavailable .*result=repeat-keys=i,l/);
});

test("J40 rejects empty posts, mixed argument positions and disagreements across three sources", () => {
    for (const mode of ["empty","mixed","divergent","overflow"]) {
        const t = trial({events:"handle", deliver(o,data,cmd,count,listener) {
            if (mode === "empty") return listener();
            if (mode === "mixed") return cmd === query ? listener("private", data) : listener(data);
            if (mode === "overflow") return listener("x".repeat(8193), data);
            o.text += data + "\n";
            child(o, data);
            listener(cmd === query ? reply("b","v") : data);
        }});
        const result = t.drain();
        if (mode === "empty" || mode === "overflow") {
            assert.equal(t.count, 0);
            assert.match(result, /result=no-marker /);
        } else assert.ok(result.includes(mode === "mixed" ? "result=ambiguous " : "result=disagreement "));
    }
});

test("J40 skips lookup for no marker, command echo, duplicate, prior contents or false positives", () => {
    for (const [cases, reason] of [
        [{deliver() {}}, "no-marker"],
        [{deliver(o, data, command) {o.text = "> " + command;}}, "no-marker"],
        [{deliver(o, data) {o.text = data + " extra";}}, "no-marker"],
        [{deliver(o, data) {o.text = data + "\n" + data;}}, "no-marker"],
        [{deliver(o) {o.text = "AMK40_1_1_READY";}}, "no-marker"],
        [{prepare(o) {o.text = "private history";}}, "prefilled"],
        [{prepare(o) {child(o, "private history");}}, "prefilled"],
        [{prepare(o, l) {l.text = "";}}, "label-failed"],
        [{prepare(o) {o.paneltype = "Panel";}}, "wrong-type"],
        [{factory(type, p) {if (type === "ConsoleText") throw Error("private"); return p;}}, "setup-error"],
        [{prepare(o) {o.text = "x".repeat(8193);}}, "limit"],
        [{prepare(o) {for(let i=0; i<25; i++) child(o,"");}}, "limit"],
        [{prepare(o) {o.children.push(o);}}, "limit"]
    ]) {
        const t = trial(cases);
        assert.ok(t.drain().includes("result=" + reason + " "), reason);
        assert.equal(t.count, 0);
        assert.equal(t.commands.length, reason === "no-marker" ? 1 : 0);
    }
});

test("J40 rejects unrelated, compound, malformed, unsupported and duplicate rows", () => {
    for (const wrong of [
        keyRow("i").replace("Player 0","Player 1"), keyRow("abc"), keyRow("scancode99"),
        keyRow("scancode012"), keyRow("scancode00015"),
        keyRow("i").replace("mantle","mantle; private"), keyRow("i").replace("mantle","mantle2"),
        'bind [player 0]: "i" = "+in_mantle"', 'private', reply("i", "scancode12"),
        reply("l","l"), reply("i") + "\nprivate", keyRow("i") + " extra"
    ]) {
        const t = trial({lookup: () => wrong});
        assert.match(t.drain(), /result=ambiguous /);
        assert.equal(t.count, 1);
    }
    assert.match(trial({lookup: () => ""}).drain(), /result=no-rows /);
    assert.match(trial({lookup: n => n === 1 ? reply("i","l") : reply("b","v")}).drain(), /result=changed /);
});

test("J40 never joins split frames or accepts contradictory readings", () => {
    for (const method of ["split","contradiction","truncated","replayed","inverted"]) {
        const t = trial({deliver(o,data,cmd,n) {
            if (cmd.endsWith("_READY")) { child(o,data); o.text += data + "\n"; return; }
            if (method === "split") {
                if (cmd.endsWith("_BEGIN")) child(o, data);
                else o.text += data + "\n";
                return;
            }
            if (method === "replayed" && n === 2 || method === "truncated" && cmd.endsWith("_END")) return;
            if (method === "inverted") {
                o.text = data + "\n" + o.text;
                child(o, data);
                o.children.unshift(o.children.pop());
                return;
            }
            o.text += data + "\n";
            child(o, cmd === query && method === "contradiction" ? reply("b", "v") : data);
        }});
        const log = t.drain();
        assert.match(log, /result=(disagreement|incomplete|invalid-order) /);
        assert.doesNotMatch(log, /repeat-keys/);
    }
});

test("J40 handles timeouts, close, destroyed receivers and scheduler failures", () => {
    const t = trial({visible:false});
    assert.equal(t.drain(), undefined);
    assert.deepEqual(t.made, []);
    for (const stop of [x => x.settings.AddClass("Hidden"), x => x.output.closed = true,
                         x => x.output.hittest = true]) {
        const x = trial();
        x.advance();
        x.advance();
        stop(x);
        assert.match(x.drain(), /result=interrupted /);
        assert.equal(x.count, 0);
    }
    const y = trial({stopOnQuery:true});
    assert.match(y.drain(), /result=interrupted /);
    assert.equal(y.count,1);
    const z = trial({scheduled(delay) {if (delay === 0.5) throw Error("private");}});
    assert.match(z.drain(), /result=read-error /);
});

test("J40 dollar hints stay separate, filtered and never initiate a lookup", () => {
    const t = trial({localize(value) {
        if (value === "${in_mantle}") return "I OR L";
        if (value === "${jump}") return "private arbitrary text";
        if (value === "${use}") return "";
        return value;
    }, deliver() {}});
    assert.match(t.drain(), /result=no-marker bare=i,l\/other\/empty\/literal/);
    assert.equal(t.count, 0);
});
