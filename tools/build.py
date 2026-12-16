"""Patch the two stock settings layouts and round-trip the Jump VPK."""

import argparse
import hashlib
import os
from pathlib import Path
import shutil
import string
import subprocess
import tempfile
import textwrap
import urllib.request
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "src"
BUILD = ROOT / "build"
DEST = ROOT / "add-more-keybinds-jump.vpk"
REV = "f01138fa6ce761352d3e3cc76661d6b9731602ad"
LAYOUTS = {
    "popup_settings": "d5cbaa1120a7dd5e7f58849c4521b185a772835f4f55e81329c47a9a8078b4ee",
    "citadel_popup_keybind": "85375912dc326e500ef7eef66346bd11cb77f789b84cce16a3843e2aa53f6ace",
}
POPUPS = "panorama/layout/popups"
CLI = os.environ.get("MODLOCK") or shutil.which("modlock") or str(ROOT / ".tools" / "modlock")
SCRIPT = "panorama/scripts/extra_jump"
STYLE = "panorama/styles/extra_jump"
CLIENT_READER = "scripts/vscripts/game/gameinit.lua"


def run(*args):
    return subprocess.check_output(
        [CLI, *args], env={**os.environ, "MODLOCK_NO_UPDATE_CHECK": "1"}
    )


def reference(name):
    cached = BUILD / "reference" / f"{name}.xml"
    if cached.exists():
        data = cached.read_bytes()
    else:
        url = f"https://raw.githubusercontent.com/SteamTracking/GameTracking-Deadlock/{REV}/game/citadel/pak01_dir/{POPUPS}/{name}.xml"
        with urllib.request.urlopen(url, timeout=40) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != LAYOUTS[name]:
        raise ValueError(f"Unexpected {name} layout. Review the new game version first.")
    if not cached.exists():
        cached.parent.mkdir(parents=True, exist_ok=True)
        cached.write_bytes(data)
    return data.decode("utf-8")


def insert_after(xml, marker, text):
    if xml.count(marker) != 1:
        raise ValueError(f"Expected one occurrence of {marker}")
    return xml.replace(marker, marker + "\n" + text)


def patch(name, binding_check=False):
    xml = reference(name)
    field = string.Template((SOURCE / "editor.xml").read_text(encoding="utf-8"))
    gap = '<Panel class="ColGap AMKExtra" />'
    fields = [field.substitute(slot=n) for n in range(1, 5)]
    if name == "popup_settings":
        if binding_check:
            # Dormant until the experimental Settings lookup creates its
            # temporary host. Use the same inline format as the shipped HUD.
            probe = "\n".join((SOURCE / name).read_text(encoding="utf-8")
                              for name in ("binding-check.xml", "vcfg-check.xml"))
            xml = insert_after(xml, "<snippets>", probe)
        marker = '<CitadelSettingsKeyBinder id="MantleBinder" bind="Mantle" />'
        row = string.Template((SOURCE / "jump-row.xml").read_text(encoding="utf-8"))
        xml = insert_after(xml, marker, "".join(row.substitute(slot=n) for n in (3, 4)) +
                           '<Button id="AMKAdd" hittestchildren="false">'
                           '<Panel id="AMKAddFace" hittest="false">'
                           '<Label class="ExpandSecondary" text="+" /></Panel></Button>')
        # Share the same field markup, but keep this dialog out of the row.
        editor = string.Template((SOURCE / "row-editor.xml").read_text(encoding="utf-8"))
        # Ask the same action display used by gameplay prompts for its keyboard
        # glyphs. It must never participate in the row's layout or take input.
        source = ('<CitadelBinding id="AMKMantleKeys" action="Mantle" hittest="false" '
                  'hittestchildren="false" style="visibility: collapse; ignore-parent-flow: true;" />')
        # Let the multi-key prompt lay out without drawing or taking input.
        # Keep the old collapsed prompt beside it for a like-for-like check.
        source += ('<CitadelBinding id="AMKMantleMulti" action="Mantle" show_single_bind="false" '
                   'hittest="false" hittestchildren="false" '
                   'style="opacity: 0; ignore-parent-flow: true;" />')
        xml = xml.replace("</PopupSettings>", source + editor.substitute(fields=gap.join(fields)) + "</PopupSettings>")
    else:
        # Append two fields to BindingsContainer, before the existing footer.
        marker = '\n\t\t\t</Panel>\n\t\t\t<Panel class="HR1px"'
        if xml.count(marker) != 1:
            raise ValueError("Cannot locate the end of BindingsContainer")
        xml = xml.replace(marker, "\n" + gap + gap.join(fields[2:]) + marker)
        # The original keys stay visible while the native draft records
        # an extra key. Only the separate Confirm can save an extra edit.
        for field_name in ("Primary", "Secondary"):
            xml = insert_after(xml, f'<CitadelKeyboardGlyph id="{field_name}DisplayGlyph" />',
                               f'<Panel id="AMK{field_name}" class="AMKCap AMKOriginal" hittest="false" />')
        xml = insert_after(xml, 'onactivate="CitadelConfirmKeyBind()" />',
                           '<CitadelButton id="AMKConfirm" class="Medium Fill CTA" '
                           'text="#citadel_keybind_popup_confirm" />')

    # Use the game's keyboard and mouse keycap styles for our display panels.
    xml = insert_after(xml, '<include src="s2r://panorama/styles/citadel_base_styles.vcss" />',
                       '<include src="s2r://panorama/styles/citadel_ui_keyboard_glyph.vcss" />')
    xml = xml.replace("</styles>", f'<include src="s2r://{STYLE}.vcss" />\n</styles>')
    return insert_after(xml, "</styles>", f'<scripts><include src="s2r://{SCRIPT}.vjs" /></scripts>')


def structure(element):
    return (element.tag, element.attrib, [structure(child) for child in element])


def verify_editor(settings, native):
    # The editor opens inside Settings, so the native popup's activation
    # handlers must stay in PopupKeybind even when the controls look alike.
    card = settings.find(".//Panel[@id='AMKRowEditor']/Panel[@id='AMKCard'][@class='PopupPanel']")
    if card is None or [p.get("id") for p in card] != ["AMKShadow", "AMKPaper", "AMKContent"]:
        raise ValueError("Unexpected Jump editor layers")
    if any(p.get("hittest") != "false" for p in card[:2]):
        raise ValueError("Jump background layers must not intercept clicks")
    title = ".//Label[@class='PopupTitle']"
    if card.find(title) is None or card.find(title).attrib != native.find(title).attrib:
        raise ValueError("Jump editor title differs from Bind Hotkey")
    buttons = card.findall(".//Panel[@class='AMKButtons LeftRightFlow']/CitadelButton")
    if [b.get("id") for b in buttons] != ["AMKReset", "AMKCancel", "AMKConfirm"]:
        raise ValueError("Unexpected Jump editor footer")
    for button, stock_id in zip(buttons, ("ResetBinding", "CancelBinding", "ConfirmBinding")):
        stock = native.find(f".//CitadelButton[@id='{stock_id}']")
        if "onactivate" in button.attrib or any(button.get(k) != stock.get(k) for k in ("class", "imagesrc")):
            raise ValueError(f"Unexpected Jump editor button for {stock_id}")


def script_source(binding_check=False):
    code = (SOURCE / "extra_jump.js").read_text(encoding="utf-8")
    if binding_check:
        # The normal script stays byte-identical. In the experiment, share
        # the lookup between the row and both editors' existing Confirm path.
        # Feed every exposed saved map into the original owner checks too.
        for old, new in [
            ('function bindingTable(path) {\n        var data = $.LoadKeyValuesFile(path);',
             'function bindingTable(data) {'),
            ('        if (typeof $.LoadKeyValuesFile !== "function") return;\n'
             '        ["cfg/user_keys.vcfg", "cfg/user_keys_0_slot0.vcfg"].forEach(function (path) {\n'
             '            try {\n                var map = bindingTable(path);',
             '        visitJumpTables(function (map) {\n            try {'),
        ]:
            if code.count(old) != 1:
                raise ValueError("Expected a single saved binding reader")
            code = code.replace(old, new)
        check = "\n".join((SOURCE / name).read_text(encoding="utf-8")
                          for name in ("vcfg_reader.js", "lookup_sources.js", "binding_check.js"))
        code = insert_after(code, "    var slots = [3, 4];", textwrap.indent(check, " " * 4))
        code = insert_after(code, "        var syncHighlight = keyHover(row, true);",
                            "        var refreshJump = watchJumpSettings(row, layer, sync);")
        code = insert_after(code, "            refreshRow(state.keys);",
                            "            refreshJump(state, report);")
        code = insert_after(code, '        var confirmed = compact(root.GetAttributeString(cache, "").split("|"));',
                            "        confirmed = excludeJumpNative(row, confirmed);")
        code = insert_after(code, "        opening = opening || bindings(row);", "        advanceJumpEdit();")
        code = insert_after(code, '            layer.AddClass("AMKEditing");', "            cancelJumpDraft = dismiss;")
        code = insert_after(code, '            layer.RemoveClass("AMKEditing");', "            cancelJumpDraft = null;")
        code = insert_after(code, "        root.SetAttributeString(cache, values.join(\"|\"));\n        refreshRow(values);",
                            '        rememberJumpSave(values);\n        reportJumpRow(row, "confirm", values, current.observed);')
        click = '        confirm.SetPanelEvent("onactivate", function () {'
        if code.count(click) != 1:
            raise ValueError("Unexpected Jump confirmation handler")
        start = code.index(click)
        end = code.index("\n        });", start)
        body = code[start + len(click):end]
        code = (code[:start] + "        function commitJump() {" + body + "\n        }\n" + click +
                "\n            checkJumpRemoval(row, opening, function () { return draft; }, " +
                "confirm, activeDialog, commitJump);" +
                code[end:])
    return code.encode()


def verify(archive, expected, code, binding_check=False):
    def decompile(path):
        return run("panorama", "decompile", "--archive", archive, path)

    listing = run("vpk", "list", archive).decode()
    print(listing.strip())
    entries = [line.split(maxsplit=1)[-1] for line in listing.splitlines() if line.strip()]
    # Keep this independent of LAYOUTS. The editor must never load scripts
    # from the engine console or any other startup layout (PR #8).
    files = [
        "panorama/layout/popups/popup_settings.vxml_c",
        "panorama/layout/popups/citadel_popup_keybind.vxml_c",
        "panorama/scripts/extra_jump.vjs_c",
        "panorama/styles/extra_jump.vcss_c",
    ]
    if binding_check:
        files.append("scripts/vscripts/game/gameinit.lua")
    if sorted(entries) != sorted(files):
        raise ValueError(f"Unexpected package contents: {entries}")
    if binding_check:
        with tempfile.TemporaryDirectory(dir=BUILD) as folder:
            run("vpk", "unpack", archive, folder, CLIENT_READER)
            if (Path(folder) / CLIENT_READER).read_bytes() != (SOURCE / "jump_reader.lua").read_bytes():
                raise ValueError("Client reader changed during packaging")
    for name, xml in expected.items():
        layout = ET.fromstring(decompile(f"{POPUPS}/{name}.vxml_c"))
        if [item.get("src") for item in layout.findall(".//scripts/include")] != [f"s2r://{SCRIPT}.vjs"]:
            raise ValueError(f"Unexpected script includes in {name}")
        if structure(layout) != structure(ET.fromstring(xml)):
            raise ValueError(f"Compiled {name} does not match patched layout")
        if any(item.get("id", "").startswith("AMKDisplay") and len(item) for item in layout.iter()):
            raise ValueError(f"Extra binding fields must start empty in {name}")
        if name == "popup_settings":
            verify_editor(layout, ET.fromstring(expected["citadel_popup_keybind"]))
            for n in (3, 4):
                group = layout.find(f".//Panel[@id='AMKSlot{n}'][@hittest='false'][@hittestchildren='true']")
                if group is None or group.find("Label[@class='AMKOr'][@hittest='false']") is None:
                    raise ValueError(f"Slot {n} must leave its OR separator outside the key target")
                cap = group.find(f"Panel[@id='AMKKey{n}'][@hittestchildren='false']")
                if cap is None or cap.find("Panel[@id='AMKText'][@class='KeyboardKeyGlyphContainer']/Label[@id='KeyboardLetter']") is None:
                    raise ValueError(f"Missing Settings keyboard snippet for slot {n}")
                mouse = cap.find("Panel[@id='AMKMouse'][@class='MouseButtonGlyphContainer']")
                if mouse is None or [p.get("id") for p in mouse] != ["MouseButtonBG", "MouseButtonImage"]:
                    raise ValueError(f"Missing Settings mouse snippet for slot {n}")
            labels = layout.findall(".//Button[@id='AMKAdd'][@hittestchildren='false']/"
                                    "Panel[@id='AMKAddFace'][@hittest='false']/Label")
            if len(labels) != 1 or labels[0].get("class") != "ExpandSecondary" or labels[0].get("text") != "+":
                raise ValueError("Expected one stock plus label on the Jump add button")
    if decompile(SCRIPT + ".vjs_c").rstrip(b"\n") != code.rstrip(b"\n"):
        raise ValueError("JavaScript changed during compilation")
    css = decompile(STYLE + ".vcss_c")
    if any(rule not in css for rule in (b".AMKSlot", b".AMKJump", b"#AMKCard .PopupTitle",
                                        b"#AMKPaper", b"AMKFieldPulse", b"AMKCursorBlink")):
        raise ValueError("Style rules missing from VPK")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--binding-check", action="store_true", help="Build the separate Jump lookup experiment")
    args = parser.parse_args()
    dest = ROOT / "add-more-keybinds-jump-check.vpk" if args.binding_check else DEST
    BUILD.mkdir(exist_ok=True)
    if run("version").decode().split()[-1] != "v0.1.150":
        raise ValueError("Use Modlock v0.1.150 to reproduce this build")
    code = script_source(args.binding_check)
    subprocess.run(["node", "--check"], input=code, check=True)
    layouts = {name: patch(name, args.binding_check) for name in LAYOUTS}
    with tempfile.TemporaryDirectory(dir=BUILD) as tmp:
        stage = Path(tmp) / "extra_jump"
        (stage / POPUPS).mkdir(parents=True)
        for name, xml in layouts.items():
            ET.fromstring(xml)
            (stage / POPUPS / f"{name}.xml").write_bytes(xml.encode())
        for path in [SCRIPT + ".js", STYLE + ".css"]:
            target = stage / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(code if path == SCRIPT + ".js" else (SOURCE / target.name).read_bytes())
        archive = Path(tmp) / dest.name
        run("panorama", "compile", "-o", archive, stage)
        if args.binding_check:
            # The pinned game.gameinit module is empty. Keep core init,
            # the console layout and the standard package untouched.
            payload = Path(tmp) / "payload"
            run("vpk", "unpack", archive, payload)
            hook = payload / CLIENT_READER
            hook.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(SOURCE / "jump_reader.lua", hook)
            archive = Path(tmp) / "check.vpk"
            run("vpk", "pack", payload, archive)
        verify(archive, layouts, code, args.binding_check)
        archive.replace(dest)
        print(hashlib.sha256(dest.read_bytes()).hexdigest(), dest.name)


if __name__ == "__main__":
    main()
