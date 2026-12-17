const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const path = require("node:path");
const {ui, Panel, glyph, script} = require("./panorama.js");

const check = execFileSync("python3", ["-B", "-c",
    "import build,sys; sys.stdout.buffer.write(build.script_source(True))"
], {cwd:path.join(__dirname, "../tools"),encoding:"utf8"});
const jump = "Jump / mantle", right = "Move right (strafe)";
function load({setup, localize}={}) {
    const u = ui("", "J", {
        setup(root) {
            const settings = root.FindChildTraverse("PopupSettings");
            for (const id of ["AMKMantleKeys","AMKMantleMulti"]) {
                const kb = new Panel("KeyboardBindingComponent", new Panel(id, settings));
                for (const [id,key] of [["MainBind","SPACE"],["SecondaryBind","J"]]) {
                    glyph(kb,id,key);
                    kb.FindChild(id).AddClass("KeyboardGlyph");
                }
            }
            setup?.(settings);
        },
        $: {
            Localize(token, owner) {
                if (token === "#citadel_keybind_right") return right;
                if (token === "#citadel_keybind_mantle") return jump;
                if (token === "#UI_Spacebar") return "SPACE";
                if (token === "#UI_Backspace") return "BACKSPACE";
                return localize?.(token,owner) ?? token;
            },
            RegisterForUnhandledEvent(name) { return name; },
            UnregisterForUnhandledEvent() {}
        }
    },check);
    u.lines = () => u.messages.filter(m => m.startsWith("[Jump] J33 "));
    u.show = () => {
        u.settings.RemoveClass("Hidden");
        u.settings.AddClass("SettingsPopupVisible");
        u.body.handlers.onfocus();
        u.tick(1.2);
    };
    return u;
}

function stock(u) {
    const p = u.open(right,false,"Secondary");
    p.setPrimary("D"); p.setSecondary("");
    const g = p.find("SecondaryBindingContainer");
    const dupe = new Panel("DupeBindingContainer2", g);
    const set = glyph(dupe,"SecondaryDupeDisplayGlyph","");
    const label = new Panel("ExistingBinding",dupe);
    return {p,g,dupe,set,label};
}

test("J33 never starts the archived Lua handshake, opens an editor or assumes the sample keys", () => {
    assert.doesNotMatch(check,/amk_jump_(read|status|reply)_v|AMKClientState|AMKConfigReply/);
    assert.doesNotMatch(script,/J33|traceNativeDialog/);
    const u = load();
    u.tick(2);
    assert.deepEqual(u.lines(),[]);
    u.show();
    u.row.handlers.onmouseover();
    u.tick(1);
    assert.equal(u.lines().filter(m=>m.includes("open=")).length,1);
    assert.match(u.lines().join("\n"),/tree collapsed=space,j multi=space,j/);
    assert.match(u.lines().join("\n"),/result=no-reply/);
    assert.deepEqual(u.dialogs,[]);
    u.settings.AddClass("Hidden"); u.tick(0.4); u.show();
    assert.equal(u.lines().filter(m=>m.includes("open=")).length,2);
    assert.equal(u.commands.filter(c=>c==="key_findbinding +in_mantle").length,2);
    for (const cmd of u.commands) assert.match(cmd,/^(?:echo AMK_[0-9_]+(?:BEGIN|END)|citadel_use_ui_keybindings|key_findbinding \+in_mantle)$/);
    assert.equal(u.root.GetAttributeString("amk_jump_keys",""),"");
});

test("J33 distinguishes ordinary, unclassified, hidden and modifier labels without trusting them", () => {
    const u = load({setup(settings) {
        const kb = settings.FindChildTraverse("AMKMantleMulti").FindChildTraverse("KeyboardBindingComponent");
        const wrap = new Panel("Extra",kb);
        new Panel("KeyboardLetter",wrap).text = "B";
        const hidden = new Panel("Old",kb);
        hidden.visible = false;
        new Panel("KeyboardLetter",hidden).text = "V";
        const mod = new Panel("ModifierGlyph",kb);
        new Panel("KeyboardLetter",mod).text = "X";
        new Panel("KeyboardLetter",wrap).text = "private text";
        new Panel("KeyboardLetter",new Panel("GamePadBindingComponent",settings)).text = "Q";
        new Panel("KeyboardLetter",new Panel("AMKSlot",settings)).text = "Y";
    }});
    u.show();
    const tree = u.lines().find(m=>m.includes("tree "));
    assert.match(tree,/collapsed=space,j multi=space,j,\*b,\*\?,~\*v,\+\*x native=/);
    assert.doesNotMatch(tree,/private|,q|,y/);
    assert.equal(u.root.GetAttributeString("amk_jump_keys",""),"");
    assert.ok(u.extra.BHasClass("AMKAvailable"));
});

test("J33 reports inaccessible or oversized branches separately and keeps the editor working", () => {
    const u = load({setup(settings) {
        const kb = id=>settings.FindChildTraverse(id).FindChildTraverse("KeyboardBindingComponent");
        kb("AMKMantleKeys").Children=()=>{throw Error("private");};
        for(let i=0;i<130;i++) new Panel("Other",kb("AMKMantleMulti"));
    }});
    u.show();
    assert.match(u.lines().join("\n"),/collapsed=unreadable multi=limit/);
    const p=u.clickPlus(); p.click("AMKCancel");
    assert.deepEqual(u.nativeSaves,[]);
});

test("J33 reads command hints on the actual Jump popup without importing unconfirmed labels", () => {
    const u = load({localize(token,owner) {
        if (owner?.id==="PopupKeybind") {
            if (token==="{s:command}") return jump;
            if (token==="{s:in_mantle}") return "scancode12 / L";
            if (token==="{g:citadel_keybind:'+in_mantle'}") return "B | V";
            if (token==="{g:citadel_keybind:'Mantle'}") return '<panel paneltype="CitadelBinding" action="Mantle" />';
        }
        if (token==="{s:in_mantle_amk_unassigned}") return "private information";
    }});
    u.show();
    const p=u.open(jump,false,"Primary");
    u.tick(0.8);
    assert.match(u.lines().join("\n"),/popup=jump commandMatch=1 hints=i,l\/other\/action\/b,v\/literal/);
    assert.doesNotMatch(u.lines().join("\n"),/private/);
    assert.equal(p.face(3),undefined);
    p.click("CancelBinding");
    assert.deepEqual(u.nativeSaves,[]);
    assert.equal(u.root.GetAttributeString("amk_jump_keys",""),"");
});

test("J33 isolates the second native duplicate panel and distinguishes an old J from current I", () => {
    const u=load(), {p,g,dupe,set,label}=stock(u);
    new Panel("ExistingBinding",new Panel("DupeBindingContainer1",p.find("PrimaryBindingContainer"))).text="sensitive";
    u.tick(0.31);
    p.type("J");
    g.AddClass("AlreadyBound");
    set("J"); label.text="<b>Jump / mantle</b>";
    u.tick(0.5);
    assert.match(u.lines().at(-1),/key=j active=0 conflict=1 .*owner=jump dupeKey=j labelJump=1/);
    p.click("SecondaryBinding");
    p.type("I");
    dupe.visible=false;
    g.RemoveClass("AlreadyBound");
    u.tick(0.5);
    assert.match(u.lines().at(-1),/key=i active=0 conflict=0 .*owner=unverified dupeKey=j labelJump=1/);
    g.AddClass("InvalidBinding"); u.tick(0.3);
    assert.match(u.lines().at(-1),/invalid=1/);
    p.click("CancelBinding");
    const count=u.lines().length;
    u.tick(40);
    assert.equal(u.lines().length,count);
    assert.doesNotMatch(u.lines().join("\n"),/sensitive/);
    assert.deepEqual([...u.nativeSaves,...u.commands,...u.requests],[]);
});

test("J33 records duplicate-only feedback, deduplicates it and stops on timeout", () => {
    const u=load(), {p,g,set,label}=stock(u);
    p.blur();
    g.AddClass("AlreadyBound");
    set("I"); label.text=jump;
    u.tick(31);
    assert.equal(u.lines().length,1);
    assert.match(u.lines()[0],/key=- .*owner=unverified dupeKey=i labelJump=1/);
    p.setSecondary("L"); u.tick(1);
    assert.equal(u.lines().length,1);
    p.click("CancelBinding");
});

test("J33 leaves other actions and closed popups alone", () => {
    const u=load();
    const p=u.open("Dash",false,"Secondary");
    u.tick(1.5); p.click("CancelBinding");
    const q=stock(u); q.p.click("CancelBinding");
    u.tick(2);
    assert.deepEqual(u.lines(),[]);
    assert.deepEqual(u.commands,[]);
    assert.deepEqual(u.nativeSaves,[]);
});

test("J33 waits for a delayed localized popup and updates a late conflict label exactly once", () => {
    const u=load(), {p,g,set,label}=stock(u);
    p.find("BindingCommandName").text="";
    u.tick(0.3);
    p.find("BindingCommandName").text=right;
    p.type("I");
    g.AddClass("AlreadyBound");
    set("I");
    u.tick(0.3);
    assert.match(u.lines().at(-1),/owner=- dupeKey=i/);
    label.text=jump;
    u.tick(2);
    assert.equal(u.lines().filter(s=>s.includes("owner=jump")).length,1);
    p.click("CancelBinding");
    assert.deepEqual([...u.nativeSaves,...u.commands],[]);
});
