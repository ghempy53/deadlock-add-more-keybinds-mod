"""Patch the stock popup layouts and round-trip the Jump VPK."""

import argparse
import hashlib
import os
from pathlib import Path
import re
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
DEST = ROOT / "add-more-keybinds-jump-native-editor.vpk"
SLOT_PAGE = "panorama/amk-v1.html"
PROBE_PAGE = "panorama/amk-j52.html"
ARCHIVE = ROOT / "archive"
DISCOVERY_SCRIPT = "panorama/scripts/amk_discovery"
REV = "f01138fa6ce761352d3e3cc76661d6b9731602ad"
LAYOUTS = {
    "popup_settings": "d5cbaa1120a7dd5e7f58849c4521b185a772835f4f55e81329c47a9a8078b4ee",
    "citadel_popup_keybind": "85375912dc326e500ef7eef66346bd11cb77f789b84cce16a3843e2aa53f6ace",
}
POPUPS = "panorama/layout/popups"
MAP_POPUP = "panorama/layout/popups/popup_keybind_map"
MAP_SCRIPT = "panorama/scripts/amk_live_map"
CLI = os.environ.get("MODLOCK") or shutil.which("modlock") or str(ROOT / ".tools" / "modlock")
SCRIPT = "panorama/scripts/extra_jump"
STYLE = "panorama/styles/extra_jump"
FILE_SCRIPT = "panorama/scripts/amk_files"
CONTROL_SCRIPT = "panorama/scripts/amk_controls"
ENGINE_SCRIPT = "panorama/scripts/amk_engine"
HUD_SCRIPT = "panorama/scripts/amk_hud"
TOKEN_SCRIPT = "panorama/scripts/amk_tokens"
LOOKUP_SCRIPT = "panorama/scripts/amk_lookup"
PROFILE_SCRIPT = "panorama/scripts/amk_profile"
PROFILE_CONTROL = "cfg/amk_j44_control.vcfg"
PROFILE_MARKER = b'"config"\n{\n\t"amk_control" "j44"\n\t"bindings"\n\t{\n\t\t"b" "+amk44_marker"\n\t}\n}\n'
TOKEN_FILE = "resource/keybindings_english.txt"
HIDEOUT = "panorama/layout/hud_hideout"
DASHBOARD = "panorama/layout/base_dashboard"
CONTROL = "cfg/amk_j35_probe.vcfg"
MARKER = b'"config"\n{\n\t"amk_control" "j35"\n}\n'


def run(*args):
    return subprocess.check_output(
        [CLI, *args], env={**os.environ, "MODLOCK_NO_UPDATE_CHECK": "1"}
    )


def pinned_resource(resource, digest):
    cached = BUILD / "reference" / Path(resource).name
    if cached.exists():
        data = cached.read_bytes()
    else:
        url = f"https://raw.githubusercontent.com/SteamTracking/GameTracking-Deadlock/{REV}/game/{resource}"
        with urllib.request.urlopen(url, timeout=40) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Unexpected {resource}. Review the new game version first.")
    if not cached.exists():
        cached.parent.mkdir(parents=True, exist_ok=True)
        cached.write_bytes(data)
    return data.decode("utf-8")


def reference(name):
    return pinned_resource(f"citadel/pak01_dir/{POPUPS}/{name}.xml", LAYOUTS[name])


def insert_after(xml, marker, text):
    if xml.count(marker) != 1:
        raise ValueError(f"Expected one occurrence of {marker}")
    return xml.replace(marker, marker + "\n" + text)


def patch(name, binding_check=False, *, memory=False, unified=False):
    xml = reference(name)
    field = string.Template((SOURCE / "editor.xml").read_text(encoding="utf-8"))
    gap = '<Panel class="ColGap AMKExtra" />'
    fields = [field.substitute(slot=n) for n in range(1, 5)]
    if name == "popup_settings":
        if binding_check:
            # Dormant until the experimental Settings lookup creates its
            # temporary host. Use the same inline format as the shipped HUD.
            probe = (SOURCE / "binding-check.xml").read_text(encoding="utf-8")
            xml = insert_after(xml, "<snippets>", probe)
        marker = '<CitadelSettingsKeyBinder id="MantleBinder" bind="Mantle" />'
        row = string.Template((SOURCE / "jump-row.xml").read_text(encoding="utf-8"))
        # A plain panel lets the existing native parent handle activation.
        add = "Panel" if unified else "Button"
        xml = insert_after(xml, marker, "".join(row.substitute(slot=n) for n in (3, 4)) +
                           f'<{add} id="AMKAdd" hittestchildren="false">'
                           '<Panel id="AMKAddFace" hittest="false">'
                           f'<Label class="ExpandSecondary" text="+" /></Panel></{add}>')
        # Ask the same action display used by gameplay prompts for its keyboard
        # glyphs. It must never participate in the row's layout or take input.
        source = ('<CitadelBinding id="AMKMantleKeys" action="Mantle" hittest="false" '
                  'hittestchildren="false" style="visibility: collapse; ignore-parent-flow: true;" />')
        # Let the multi-key prompt lay out without drawing or taking input.
        # Keep the old collapsed prompt beside it for a like-for-like check.
        source += ('<CitadelBinding id="AMKMantleMulti" action="Mantle" show_single_bind="false" '
                   'hittest="false" hittestchildren="false" '
                   'style="opacity: 0; ignore-parent-flow: true;" />')
        if memory:
            # Same local-only control as hideout_in_world_ranked.xml at the pin.
            source += ('<CitadelUserName id="AMKLocalAccount" accountid="local" hittest="false" '
                       'hittestchildren="false" acceptsfocus="false" '
                       'style="visibility: collapse; ignore-parent-flow: true;" />')
        if not unified:
            # Only archived builds use a second editor inside Settings.
            editor = string.Template((SOURCE / "row-editor.xml").read_text(encoding="utf-8"))
            source += editor.substitute(fields=gap.join(fields))
        xml = replace_once(xml, "</PopupSettings>", source + "</PopupSettings>")
    else:
        # Append two fields to BindingsContainer, before the existing footer.
        marker = '\n\t\t\t</Panel>\n\t\t\t<Panel class="HR1px"'
        if xml.count(marker) != 1:
            raise ValueError("Cannot locate the end of BindingsContainer")
        xml = xml.replace(marker, "\n" + gap + gap.join(fields[2:]) + marker)
        if unified:
            # Use the stock artwork and localized tooltip without firing a native reset.
            matches = re.findall(r'<CitadelButton id="ResetBinding" [^>]+/>', xml)
            if len(matches) != 1:
                raise ValueError("Expected one native Reset button")
            stock = matches[0]
            extra = replace_once(stock, 'id="ResetBinding"', 'id="AMKReset"')
            extra = replace_once(extra, 'class="Medium Fill"', 'class="Medium Fill AMKExtraReset"')
            extra = replace_once(extra, ' onactivate="CitadelResetKeybinding()"', "")
            xml = replace_once(xml, stock, extra + "\n" + stock)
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
    xml = replace_once(xml, "</styles>", f'<include src="s2r://{STYLE}.vcss" />\n</styles>')
    return insert_after(xml, "</styles>", f'<scripts><include src="s2r://{SCRIPT}.vjs" /></scripts>')


def structure(element):
    return (element.tag, element.attrib, [structure(child) for child in element])


def verify_editor(settings, native, *, unified=False):
    if unified:
        if len(settings.findall(".//CitadelSettingsKeyBinder[@bind='Mantle']")) != 1:
            raise ValueError("Jump must use the original Mantle binder")
        for name in ("AMKRowEditor", "AMKField3", "AMKField4", "AMKConfirm", "AMKReset"):
            if settings.find(f".//*[@id='{name}']") is not None:
                raise ValueError(f"Unexpected second editor control in Settings: {name}")
        for name in ("PrimaryBinding", "SecondaryBinding", "AMKField3", "AMKField4"):
            if len(native.findall(f".//*[@id='BindingsContainer']//*[@id='{name}']")) != 1:
                raise ValueError(f"Expected one {name} inside Bind Hotkey")
        buttons = native.findall(".//Panel[@class='Buttons']/CitadelButton")
        if [b.get("id") for b in buttons] != ["AMKReset", "ResetBinding", "CancelBinding",
                                              "ConfirmBinding", "AMKConfirm"]:
            raise ValueError("Unexpected Bind Hotkey button order")
        extra, stock = buttons[:2]
        expected = dict(stock.attrib, id="AMKReset", **{"class": stock.get("class") + " AMKExtraReset"})
        if expected.pop("onactivate", None) != "CitadelResetKeybinding()" or extra.attrib != expected:
            raise ValueError("Unexpected Jump Reset button attributes")
        return
    # The archived editor opens inside Settings, so the native popup's activation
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


def replace_once(code, old, new):
    if code.count(old) != 1:
        raise ValueError(f"Expected one occurrence of {old}")
    return code.replace(old, new)


def replace_count(text, old, new, count):
    if text.count(old) != count:
        raise ValueError(f"Expected {count} occurrences of {old!r}")
    return text.replace(old, new)


def select_variant(text, protected, marker="guarded", alternate="// @original"):
    """Keep explicit guarded blocks or their original lines, never both."""
    result = []
    mode = None
    for line in text.splitlines(keepends=True):
        tag = line.strip()
        if tag == "// @" + marker and mode is None:
            mode = True
        elif tag == alternate and mode is True:
            mode = False
        elif tag == "// @end" + marker and mode is not None:
            mode = None
        elif tag in ("// @" + marker, alternate, "// @end" + marker):
            raise ValueError(f"Unexpected variant marker {tag}")
        elif mode is None or mode == protected:
            result.append(line)
    if mode is not None:
        raise ValueError("Unclosed guarded block")
    return "".join(result)


def shared(name, protected=False):
    module = (SOURCE / "shared" / (name + ".js")).read_text(encoding="utf-8")
    return select_variant(module, protected).rstrip("\n") + "\n\n"


def module_source(filename, protected=False, *, persistence=False, memory=False,
                  tint=False, idle=False, focus=False, confirm=False, reset=False, capture=False,
                  steady=False, oneclick=False, plan=False, removal=False, promotion=False, warning=False,
                  input_fix=False, unified=False):
    text = select_variant((SOURCE / filename).read_text(encoding="utf-8"), protected)
    if "// @plan" in text:
        text = select_variant(text, plan, "plan", "// @legacyPlan")
    if "// @oneclick" in text or "// @legacyOneclick" in text or "// @endoneclick" in text:
        text = select_variant(text, oneclick, "oneclick", "// @legacyOneclick")
    if "// @memory" in text or "// @endmemory" in text:
        text = select_variant(text, memory, "memory")
    if "// @tint" in text or "// @endtint" in text:
        text = select_variant(text, tint, "tint", "// @untinted")
    if "// @idle" in text or "// @endidle" in text:
        text = select_variant(text, idle, "idle", "// @direct")
    if "// @focus" in text or "// @endfocus" in text:
        text = select_variant(text, focus, "focus", "// @unfocused")
    if "// @confirm" in text or "// @unconfirmed" in text or "// @endconfirm" in text:
        text = select_variant(text, confirm, "confirm", "// @unconfirmed")
    if "// @reset" in text or "// @endreset" in text:
        text = select_variant(text, reset, "reset")
    if "// @capture" in text or "// @legacyCapture" in text or "// @endcapture" in text:
        text = select_variant(text, capture, "capture", "// @legacyCapture")
    if "// @steady" in text or "// @endsteady" in text:
        text = select_variant(text, steady, "steady")
    if "// @persistence" in text or "// @endpersistence" in text:
        text = select_variant(text, persistence, "persistence")
    for name in re.findall(r"^// @shared ([a-z_]+)$", text, re.MULTILINE):
        text = replace_once(text, f"// @shared {name}\n", shared(name, protected))
    if "// @removal" in text:
        text = select_variant(text, removal, "removal", "// @legacyRemoval")
    if "// @promotion" in text:
        text = select_variant(text, promotion, "promotion", "// @legacyPromotion")
    if "// @warning" in text or "// @legacyWarning" in text or "// @endwarning" in text:
        text = select_variant(text, warning, "warning", "// @legacyWarning")
    if "// @inputFix" in text or "// @legacyInputFix" in text or "// @endinputFix" in text:
        text = select_variant(text, input_fix, "inputFix", "// @legacyInputFix")
    if "// @unified" in text or "// @legacyUnified" in text or "// @endunified" in text:
        text = select_variant(text, unified, "unified", "// @legacyUnified")
    if "// @shared" in text:
        raise ValueError(f"Unresolved shared module in {filename}")
    return text


def discovery_reader(native=False, *, protected=False):
    # Archived entry points and the live reader include the same named
    # modules. No source boundaries depend on comments in past experiments.
    common = "".join(shared(part, protected) for part in ("profile_keys", "profile_io", "profile_samples"))
    if native or protected:
        # Keep archived resources reproducible. Reuse the exact profile parser,
        # calibrated file checks and comparison. Only service owners read files.
        common = replace_once(common, "sample(hud, repeat)", "sample(owners, repeat)")
        common = replace_once(common, "var owners = services(), out =", "var out =")
        common = replace_once(common, "        if (!repeat) hints(owners, hud);\n", "")
        common = replace_once(common, "stores = 0, caches = 0;", "stores = 0, caches = 0, blocked = 0;")
        common = replace_count(common, "                } catch (_) {}\n", "                } catch (_) { blocked++; }\n", 2)
        common = replace_once(common, '" caches=" + caches);', '" caches=" + caches + " blocked=" + blocked);')
        common = replace_once(common, 'if (!repeat) log("readers=', 'log("files pass=" + (repeat ? 2 : 1) + " readers=')
        common += shared("input_services", protected)
        common = insert_after(common, "            InputAPI: function () { return InputAPI; },",
                              "            GameUIService: function () { return GameUIService; },\n"
                              "            EngineGameUI: function () { return EngineGameUI; },\n"
                              "            KeyBindingManager: function () { return KeyBindingManager; },")
        common = replace_once(common, '["InputService", "KeyBindings", "InputSystem"]',
                              '["InputService", "KeyBindings", "InputSystem", "Input", "InputAPI", "KeyBindingManager"]')
        sdk = "".join(shared(part, protected) for part in ("sdk_keys", "sdk_normalize", "sdk_queries"))
        # Live lookups can include the native pair. Filter those two only
        # after checking the complete list for duplicates and shared keys.
        sdk = replace_once(sdk, "list(jump, 2)", "list(jump, 4)")
        sdk = replace_once(sdk, "if (keys.length > 2)", "if (keys.length > 4)")
        # The earlier indexed probe treated a malformed +jump list as disjoint.
        sdk = replace_once(sdk, 'var other = list("+jump", 2).split(",");',
                           'var other = list("+jump", 2).split(",");\n'
                           '        if (/^(invalid|repeated|overflow)$/.test(other[0])) return "unverified";')
        reader = module_source("native_reader.js", protected)
        if protected:
            reader = replace_once(reader, "    // @owners", textwrap.indent(module_source("binding_owners.js").rstrip(), "    "))
        reader = replace_once(reader, "    // Include profile helpers.", common.rstrip())
        reader = replace_once(reader, "        // Include SDK helpers.", textwrap.indent(sdk.rstrip(), "    "))
        return "".join((SOURCE / f).read_text(encoding="utf-8") + "\n"
                       for f in ("native_surfaces.js", "binding_context.js")) + reader
    common = replace_once(common, "if (!repeat) hints(owners, hud);", "readEngine(owners, repeat, report);")
    common = replace_once(common, "var owners = services()", "var owners = jumpServices()")
    return replace_once(module_source("discovery_reader.js"),
                        "    // Include calibrated profile functions.", common.rstrip())


def discovery_hud(native=False, *, protected=False, live=False):
    protected = protected or bool(live)
    native = native or protected
    hud = module_source("native_hud.js" if native else "discovery_hud.js", protected,
                        persistence=live == 51)
    modules = discovery_reader(native, protected=protected)
    if not native:
        modules += (SOURCE / "discovery_scan.js").read_text(encoding="utf-8")
    script = replace_once(hud, "    // Include reader and scanner.", textwrap.indent(modules, "    "))
    return (current_version(script, live=live) if protected else script).encode()


def live_revision(live):
    """Keep live=True for the current experiment and pin archived checks by number."""
    if live is True:
        return 69
    if live in range(49, 70):
        return live
    raise ValueError(f"Unsupported live revision {live!r}")


def style_source(*, live=False):
    css = (SOURCE / "extra_jump.css").read_bytes()
    revision = live_revision(live) if live else 0
    if revision >= 56:
        css += (SOURCE / "idle_keys.css").read_bytes()
    if revision >= 57:
        css += (SOURCE / "focus_key.css").read_bytes()
    if revision >= 58:
        css += (SOURCE / "confirm.css").read_bytes()
    if revision >= 61:
        css += (SOURCE / "steady_capture.css").read_bytes()
    # The shared field styles already mirror the native caret and key fade.
    # Only historical builds override selected mouse/conflict opacity or
    # shift the caret to the side. Keep the one-click recorder independent.
    if 62 <= revision <= 65:
        css += (SOURCE / "capture_feedback.css").read_bytes()
    if revision == 65:
        css += (SOURCE / "caret.css").read_bytes()
    if revision >= 69:
        css += (SOURCE / "unified.css").read_bytes()
    return css


def current_version(script, *, live=False):
    text = script.replace("J46 ", "J48 ").replace("amk46_", "amk48_")
    if "[Jump] J48 " not in text or "amk48_live" not in text or "// @owners" in text:
        raise ValueError("Incomplete guarded build")
    if live:
        if __package__:
            from .live_version import live_version
        else:
            from live_version import live_version
        return live_version(text, live_revision(live))
    return text


def discovery_editor(code, native=False, *, protected=False, memory=False, confirm=False, capture=False,
                     unified=False):
    if native:
        preview = replace_once(shared("preview", protected), "J45 ", "J46 ")
        preview = replace_count(preview, "amk45_", "amk46_", 3)
        editor = preview + module_source("native_editor.js", protected, memory=memory, capture=capture,
                                         unified=unified)
    else:
        editor = module_source("discovery_editor.js")
    modules = discovery_reader(native, protected=protected) + editor
    code = insert_after(code, "    var slots = [3, 4];", textwrap.indent(modules, "    "))
    code = replace_once(code, "        if (!extra.length) return state;",
                        "        if (!extra.length) return previewKeys(row, first, second, state);")
    code = insert_after(code, '        $.Schedule(0.5, sync);', '        watchSavedKeys(row, layer, sync);')
    code = insert_after(code, "        opening = opening || bindings(row);", "        noteEditor(row);")
    hook = '        reportFields(dialog, layer ? "extra" : "native", opening);'
    if native:
        hook += '\n        if (!layer) inspectNativePopup(dialog, row, original);'
        code = replace_once(code, "else $.Msg(\"[Jump] The native keys did not load.",
                            "else $.Msg(\"[Jump] J46 popup failure=glyph-timeout The native keys did not load.")
        code = replace_once(code, "[Jump] Could not attach the extra slots",
                            "[Jump] J46 ui failure=attach Could not attach the extra slots")
    code = insert_after(code, '        dialog.AddClass("AMKJump");', hook)
    # J58 checks preview status directly in its Confirm handler.
    if not confirm:
        code = replace_once(code, "confirm.enabled = valid && !capture",
                            "confirm.enabled = !opening.preview && valid && !capture")
    if not protected:
        code = insert_after(code, "        var current = bindings(row);",
                            "        if (opening.preview || current.preview) return false;")
    code = replace_once(code, 'if (typeof $.LoadKeyValuesFile !== "function") return;',
                        'if (!jumpReader.safeFileReader()) return;')
    return code


def script_source(binding_check=False, *, replay_32=False, discovery=False, native=False, protected=False, live=False):
    protected = protected or bool(live)
    revision = live_revision(live) if live else 0
    memory = revision >= 53
    confirm = revision >= 58
    capture = revision >= 60
    unified = revision >= 69
    code = module_source("extra_jump.js", protected, memory=memory, tint=revision >= 55,
                         idle=revision >= 56, focus=revision >= 57, confirm=confirm,
                         reset=revision >= 59, capture=capture, steady=revision >= 61,
                         oneclick=revision >= 62, plan=revision >= 63, removal=revision >= 64,
                         promotion=revision >= 65, warning=revision >= 67, input_fix=revision >= 68,
                         unified=unified)
    if protected:
        save = module_source("guarded_save.js", persistence=live == 51, memory=memory,
                             plan=revision >= 63, removal=revision >= 64, promotion=revision >= 65)
        code = replace_once(code, "    // @save", save.rstrip())
        code = replace_once(code, "    // @guard", textwrap.indent(module_source("owner_guard.js").rstrip(), "    "))
        code = discovery_editor(code, native=True, protected=True, memory=memory, confirm=confirm,
                                capture=capture, unified=unified)
        if memory:
            account = (SOURCE / "slot_account.js").read_text(encoding="utf-8")
            storage = (SOURCE / "slot_memory.js").read_text(encoding="utf-8")
            storage = select_variant(storage, revision >= 54, "hosted")
            code = insert_after(code, '    "use strict";', textwrap.indent(account + "\n" + storage, "    "))
        return current_version(code, live=live).encode()
    if discovery or native:
        return discovery_editor(code, native).encode()
    if binding_check:
        # The normal script stays byte-identical. In the experiment, share
        # the lookup between the row and both editors' existing Confirm path.
        # Feed every exposed saved map into the original owner checks too.
        for old, new in [
            ('command.toLowerCase() === "+in_mantle"', 'actionForCommand(command) === "Mantle"'),
            ("""'bind "' + key + '" "+in_mantle"'""", """'bind "' + key + '" "' + jumpActions.Mantle + '"'"""),
            ('function bindingTable(path) {\n        var data = $.LoadKeyValuesFile(path);',
             'function bindingTable(data) {'),
            ('        if (typeof $.LoadKeyValuesFile !== "function") return;\n'
             '        ["cfg/user_keys.vcfg", "cfg/user_keys_0_slot0.vcfg"].forEach(function (path) {\n'
             '            try {\n                var map = bindingTable(path);',
             '        visitJumpOwners(keys, function (map) {\n            try {'),
        ]:
            if code.count(old) != 1:
                raise ValueError("Expected a single saved binding reader")
            code = code.replace(old, new)
        # Keep the old Lua handshake reproducible in simulations only.
        modules = ("jump_tables.js", "vcfg_reader.js" if replay_32 else "windows_check.js",
                   "indexed_jump.js", "binding_sources.js", "lookup_sources.js", "binding_check.js")
        check = "\n".join((SOURCE / name).read_text(encoding="utf-8") for name in modules)
        if not replay_32:
            code = insert_after(code, "        while (root.GetParent()) root = root.GetParent();",
                                "        traceNativeDialog();")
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


def dashboard_source():
    return pinned_resource(f"citadel/pak01_dir/{DASHBOARD}.xml",
                           "804a14832ef356bb219dfe14c8cc688122b9be9ebfefd41d9f85410c82bd484f")


def add_file_check(stage, layouts):
    # This script has no dependency on the editor. Never load the editor at startup.
    include = f'<include src="s2r://{FILE_SCRIPT}.vjs" />'
    dashboard = insert_after(dashboard_source(), "</styles>", f"<scripts>{include}</scripts>")
    (stage / (DASHBOARD + ".xml")).write_bytes(dashboard.encode())
    layouts["popup_settings"] = insert_after(layouts["popup_settings"], "<scripts>", include)
    script = (SOURCE / "file_check.js").read_bytes()
    subprocess.run(["node", "--check"], input=script, check=True)
    (stage / (FILE_SCRIPT + ".js")).write_bytes(script)


def pack_resource(archive, path, data):
    # The Panorama compiler handles only UI resources.
    with tempfile.TemporaryDirectory(dir=archive.parent) as tmp:
        contents = Path(tmp) / "files"
        run("vpk", "unpack", archive, contents)
        (contents / path).parent.mkdir(parents=True, exist_ok=True)
        (contents / path).write_bytes(data)
        packed = Path(tmp) / "with_control.vpk"
        run("vpk", "pack", contents, packed)
        packed.replace(archive)


def control_panel():
    # Only display controls. The game walks editable binder descendants for
    # its own key map, missing-bind checks and Settings export.
    box = ET.Element("Panel", id="AMK37Box", hittest="false", hittestchildren="false",
                     style="opacity: 0; ignore-parent-flow: true; width: 1px; height: 1px;")
    cases = {"Native": "Mantle", "Command": "+in_mantle", "Bare": "in_mantle",
             "Invalid": "+amk37_unassigned", "Unknown": "in_amk37_unassigned"}
    for suffix, value in cases.items():
        ET.SubElement(box, "CitadelBinding", id="Scope" + suffix, action=value,
                      actionset="Default", show_single_bind="false")
        ET.SubElement(box, "Label", id="Inline" + suffix, html="true",
                      text="{g:citadel_binding:'Default." + value + "'}")
    for suffix, value in {**cases, "LetterB": "B", "LetterV": "V"}.items():
        ET.SubElement(box, "Label", id="Key" + suffix, html="true", text="{g:citadel_key:'" + value + "'}")
    keys = list(string.ascii_lowercase + string.digits) + [
        "space", "backspace", "mouse3", "mouse4", "mouse5", "mwheelup", "mwheeldown"]
    for key in keys:
        ET.SubElement(box, "CitadelKeyboardGlyph", id="Physical_" + key, buttoncode=key)
    for child in box:
        child.set("id", "AMK37_" + child.get("id"))
    return ET.tostring(box, encoding="unicode")


def add_control_check(stage, layouts):
    script = (SOURCE / "control_check.js").read_bytes()
    subprocess.run(["node", "--check"], input=script, check=True)
    (stage / (CONTROL_SCRIPT + ".js")).write_bytes(script)
    # Load with the two working Mantle prompts. No snippet host or assumptions
    # about whether the client preserves a snippet's root panel ID.
    xml = layouts["popup_settings"].replace("</PopupSettings>", control_panel() + "</PopupSettings>")
    layouts["popup_settings"] = insert_after(xml, "<scripts>", f'<include src="s2r://{CONTROL_SCRIPT}.vjs" />')


def add_engine_check(stage, layouts):
    # Only the existing Settings context runs the experiment. In particular,
    # the engine console and startup layouts must never include a script.
    script = (SOURCE / "engine_check.js").read_bytes()
    subprocess.run(["node", "--check"], input=script, check=True)
    (stage / (ENGINE_SCRIPT + ".js")).write_bytes(script)
    include = f'<include src="s2r://{ENGINE_SCRIPT}.vjs" />'
    layouts["popup_settings"] = insert_after(layouts["popup_settings"], "<scripts>", include)


def map_source():
    return pinned_resource(f"citadel/pak01_dir/{MAP_POPUP}.xml",
                           "cf7d1e58617e4bba47f08bd9876f98caa3fd7dfe77e598bf19429b1a21211537")


def map_script(live):
    version = live_revision(live)
    if version not in (49, 50):
        raise ValueError(f"No map observer for J{version}")
    folder = SOURCE / "j49" if version == 49 else SOURCE
    script = (folder / "live_map.js").read_bytes()
    if f"[Jump] J{version} map ".encode() not in script:
        raise ValueError(f"Wrong map observer for J{version}")
    return script


def add_map_check(stage, *, live):
    # The view itself is also used by Settings Share. Only override the live popup.
    script = map_script(live)
    subprocess.run(["node", "--check"], input=script, check=True)
    (stage / (MAP_SCRIPT + ".js")).write_bytes(script)
    include = f'<scripts><include src="s2r://{MAP_SCRIPT}.vjs" /></scripts>'
    xml = insert_after(map_source(), "</styles>", include)
    (stage / (MAP_POPUP + ".xml")).write_bytes(xml.encode())


def verify_map_layout(xml):
    layout = ET.fromstring(xml)
    scripts = layout.find("scripts")
    expected = ET.fromstring('<scripts><include src="s2r://panorama/scripts/amk_live_map.vjs" /></scripts>')
    if scripts is None or structure(scripts) != structure(expected):
        raise ValueError("Keybind Map must only load the isolated map check")
    layout.remove(scripts)
    if structure(layout) != structure(ET.fromstring(map_source())):
        raise ValueError("Keybind Map UI changed")


def hideout_source():
    return pinned_resource(f"citadel/pak01_dir/{HIDEOUT}.xml",
                           "d11104ac073b81b031225babbec28c2e0f25b012d687e63e5d1264eef00f803f")


def token_file():
    # Preserve the BOM, whitespace and every stock token. Never replace a
    # translated string or distribute an empty localization file.
    stock = pinned_resource("core/" + TOKEN_FILE,
                            "1e26a1008299d4e5dbe773d72733d3e94e725d1bf4a230dd110369264a05f4d3")
    extra = (SOURCE / "token_check.txt").read_text(encoding="utf-8")
    names = set()
    for line in extra.splitlines():
        entry = re.fullmatch(r'"(AMK42_[a-z_]+)"[ \t]+"([^"\\\x00]+)"', line)
        if not entry:
            raise ValueError("Expected a private J42 token")
        name = entry[1].lower()
        if name in names or name in stock.lower():
            raise ValueError("Duplicate J42 token")
        names.add(name)
    if not stock.endswith("\n}\n}\n") or "amk42_marker" not in names:
        raise ValueError("Unexpected localization file")
    return (stock[:-4] + extra.rstrip() + "\n" + stock[-4:]).encode()


def add_hideout_check(stage, source, path, native=False, protected=False, live=False):
    script = (discovery_hud(native, protected=protected, live=live) if path == DISCOVERY_SCRIPT
              else module_source(source).encode())
    subprocess.run(["node", "--check"], input=script, check=True)
    (stage / (path + ".js")).write_bytes(script)
    include = f'<scripts><include src="s2r://{path}.vjs" /></scripts>'
    xml = insert_after(hideout_source(), "</styles>", include)
    (stage / (HIDEOUT + ".xml")).write_bytes(xml.encode())


def verify(archive, expected, code, binding_check=False, *, file_check=False, control_check=False,
           engine_check=False, hud_check=False, token_check=False, lookup_check=False, profile_check=False,
           discovery=False, native=False, protected=False, live=False):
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
    if live in (49, 50):
        files.extend(["panorama/layout/popups/popup_keybind_map.vxml_c", "panorama/scripts/amk_live_map.vjs_c"])
        verify_map_layout(decompile(MAP_POPUP + ".vxml_c"))
        if decompile(MAP_SCRIPT + ".vjs_c").rstrip(b"\n") != map_script(live).rstrip(b"\n"):
            raise ValueError("Keybind Map script changed during compilation")
    if live in (52, 53):
        page = SLOT_PAGE if live == 53 else PROBE_PAGE
        files.append(page)
        with tempfile.TemporaryDirectory(dir=BUILD) as tmp:
            run("vpk", "unpack", archive, tmp, page)
            if (Path(tmp) / page).read_bytes() != (SOURCE / Path(page).name).read_bytes():
                raise ValueError("Missing or incorrect slot memory page")
    if file_check:
        files.extend([CONTROL, DASHBOARD + ".vxml_c", FILE_SCRIPT + ".vjs_c"])
        dashboard = ET.fromstring(decompile(DASHBOARD + ".vxml_c"))
        scripts = dashboard.find("scripts")
        if scripts is None or [e.get("src") for e in scripts] != [f"s2r://{FILE_SCRIPT}.vjs"]:
            raise ValueError("Dashboard must only run the isolated file diagnostic")
        dashboard.remove(scripts)
        if structure(dashboard) != structure(ET.fromstring(dashboard_source())):
            raise ValueError("Dashboard UI changed")
        if decompile(FILE_SCRIPT + ".vjs_c").rstrip() != (SOURCE / "file_check.js").read_bytes().rstrip():
            raise ValueError("File diagnostic changed during compilation")
        with tempfile.TemporaryDirectory(dir=BUILD) as tmp:
            run("vpk", "unpack", archive, tmp, CONTROL)
            if (Path(tmp) / CONTROL).read_bytes() != MARKER:
                raise ValueError("Missing or incorrect file diagnostic control")
    if control_check:
        files.append(CONTROL_SCRIPT + ".vjs_c")
        if decompile(CONTROL_SCRIPT + ".vjs_c").rstrip() != (SOURCE / "control_check.js").read_bytes().rstrip():
            raise ValueError("Native control check changed during compilation")
    if engine_check:
        files.append(ENGINE_SCRIPT + ".vjs_c")
        if decompile(ENGINE_SCRIPT + ".vjs_c").rstrip() != (SOURCE / "engine_check.js").read_bytes().rstrip():
            raise ValueError("Engine diagnostic changed during compilation")
    if token_check:
        files.append("resource/keybindings_english.txt")
        with tempfile.TemporaryDirectory(dir=BUILD) as tmp:
            run("vpk", "unpack", archive, tmp, TOKEN_FILE)
            if (Path(tmp) / TOKEN_FILE).read_bytes() != token_file():
                raise ValueError("Unexpected token file")
    if profile_check or discovery:
        files.append("cfg/amk_j44_control.vcfg")
        with tempfile.TemporaryDirectory(dir=BUILD) as tmp:
            run("vpk", "unpack", archive, tmp, PROFILE_CONTROL)
            if (Path(tmp) / PROFILE_CONTROL).read_bytes() != PROFILE_MARKER:
                raise ValueError("Missing or incorrect profile diagnostic control")
    if hud_check or token_check or lookup_check or profile_check or discovery:
        if discovery:
            path, source = "panorama/scripts/amk_discovery", None
        elif profile_check:
            path, source = "panorama/scripts/amk_profile", "profile_check.js"
        elif lookup_check:
            path, source = "panorama/scripts/amk_lookup", "lookup_check.js"
        elif token_check:
            path, source = "panorama/scripts/amk_tokens", "token_check.js"
        else:
            path, source = "panorama/scripts/amk_hud", "hud_check.js"
        files.extend(["panorama/layout/hud_hideout.vxml_c", path + ".vjs_c"])
        hideout = ET.fromstring(decompile(HIDEOUT + ".vxml_c"))
        scripts = hideout.find("scripts")
        expected_script = ET.fromstring(f'<scripts><include src="s2r://{path}.vjs" /></scripts>')
        if scripts is None or structure(scripts) != structure(expected_script):
            raise ValueError("Hideout must only load the isolated HUD check")
        hideout.remove(scripts)
        if structure(hideout) != structure(ET.fromstring(hideout_source())):
            raise ValueError("Hideout UI changed")
        expected_js = (discovery_hud(native, protected=protected, live=live) if discovery
                       else module_source(source).encode())
        if decompile(path + ".vjs_c").rstrip() != expected_js.rstrip():
            raise ValueError("HUD diagnostic changed during compilation")
    if sorted(entries) != sorted(files):
        raise ValueError(f"Unexpected package contents: {entries}")
    if (b"[Jump] J33 " in code) != binding_check or b"amk_jump_read_v" in code:
        raise ValueError("Unexpected diagnostic version")
    revision = live_revision(live) if live else 0
    for name, xml in expected.items():
        layout = ET.fromstring(decompile(f"{POPUPS}/{name}.vxml_c"))
        includes = [f"s2r://{SCRIPT}.vjs"]
        if file_check and name == "popup_settings":
            includes.insert(0, f"s2r://{FILE_SCRIPT}.vjs")
        if control_check and name == "popup_settings":
            includes.insert(0, f"s2r://{CONTROL_SCRIPT}.vjs")
        if engine_check and name == "popup_settings":
            includes.insert(0, f"s2r://{ENGINE_SCRIPT}.vjs")
        if [item.get("src") for item in layout.findall(".//scripts/include")] != includes:
            raise ValueError(f"Unexpected script includes in {name}")
        if structure(layout) != structure(ET.fromstring(xml)):
            raise ValueError(f"Compiled {name} does not match patched layout")
        if any(item.get("id", "").startswith("AMKDisplay") and len(item) for item in layout.iter()):
            raise ValueError(f"Extra binding fields must start empty in {name}")
        if name == "popup_settings":
            if engine_check:
                layout.find("scripts").remove(layout.find("scripts/include"))
                if structure(layout) != structure(ET.fromstring(patch(name))):
                    raise ValueError("Engine diagnostic changed the Settings UI")
            if control_check:
                popup = layout.find("PopupSettings")
                samples = popup.find("./Panel[@id='AMK37Box']")
                if (samples is None or len(samples) != 60
                        or samples.get("hittest") != "false" or samples.get("hittestchildren") != "false"
                        or any(p.tag not in {"Label", "CitadelBinding", "CitadelKeyboardGlyph"}
                               or not p.get("id", "").startswith("AMK37_") or len(p) for p in samples)):
                    raise ValueError("Unexpected native sample control")
                popup.remove(samples)
                layout.find("scripts").remove(layout.find("scripts/include"))
                if structure(layout) != structure(ET.fromstring(patch(name))):
                    raise ValueError("Native control check changed the Settings UI")
            verify_editor(layout, ET.fromstring(expected["citadel_popup_keybind"]), unified=revision >= 69)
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
            add = "Panel" if revision >= 69 else "Button"
            labels = layout.findall(f".//{add}[@id='AMKAdd'][@hittestchildren='false']/"
                                    "Panel[@id='AMKAddFace'][@hittest='false']/Label")
            if len(labels) != 1 or labels[0].get("class") != "ExpandSecondary" or labels[0].get("text") != "+":
                raise ValueError("Expected one stock plus label on the Jump add button")
    if decompile(SCRIPT + ".vjs_c").rstrip(b"\n") != code.rstrip(b"\n"):
        raise ValueError("JavaScript changed during compilation")
    css = decompile(STYLE + ".vcss_c")
    if any(rule not in css for rule in (b".AMKSlot", b".AMKJump", b"#AMKCard .PopupTitle",
                                        b"#AMKPaper", b"AMKFieldPulse", b"AMKCursorBlink")):
        raise ValueError("Style rules missing from VPK")
    if (b".AMKIdleKey" in css) != (revision >= 56):
        raise ValueError("Unexpected idle keycap style variant")
    if (b".AMKFocusKey" in css) != (revision >= 57):
        raise ValueError("Unexpected focused keycap style variant")
    if (b".AMKConfirmReady" in css) != (revision >= 58):
        raise ValueError("Unexpected Confirm style variant")
    if (b".AMKExtraReset" in css) != (revision >= 69):
        raise ValueError("Unexpected Jump Reset style variant")
    if (b".AMKMouseKey" in css) != (62 <= revision <= 65):
        raise ValueError("Unexpected mouse capture style variant")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    variants = parser.add_mutually_exclusive_group()
    variants.add_argument("--standard", action="store_true", help="Rebuild the archived four-slot editor")
    variants.add_argument("--binding-check", action="store_true", help="Build the separate Jump lookup experiment")
    variants.add_argument("--file-check", action="store_true", help="Test file access on the dashboard and in Settings")
    variants.add_argument("--control-check", action="store_true", help="Compare native keyboard controls in Settings")
    variants.add_argument("--engine-check", action="store_true", help="Check an isolated output control in Settings")
    variants.add_argument("--hud-check", action="store_true", help="Check binding sources in Hideout gameplay")
    variants.add_argument("--token-check", action="store_true", help="Test command names in localization variables")
    variants.add_argument("--lookup-check", action="store_true", help="Check indexed engine binding lookups in the Hideout")
    variants.add_argument("--profile-check", action="store_true", help="Check saved key access in the Hideout")
    variants.add_argument("--discovery-check", action="store_true", help="Rebuild the archived J45 scan")
    variants.add_argument("--native-check", action="store_true", help="Rebuild the archived J46 native probe")
    variants.add_argument("--guarded-check", action="store_true", help="Rebuild the archived J48 guarded editor")
    variants.add_argument("--map-check", action="store_true", help="Rebuild the archived J49 Keybind Map observer")
    variants.add_argument("--map-controls", action="store_true", help="Rebuild the archived J50 map controls")
    variants.add_argument("--persistence-check", action="store_true", help="Rebuild the archived J51 save trace")
    variants.add_argument("--slot-probe", action="store_true", help="Rebuild the archived J52 synthetic storage test")
    variants.add_argument("--local-labels", action="store_true", help="Rebuild the archived J53 bundled storage page")
    variants.add_argument("--https-labels", action="store_true", help="Rebuild the archived J54 HTTPS label test")
    variants.add_argument("--tint", action="store_true", help="Rebuild the archived J55 direct tint test")
    variants.add_argument("--idle", action="store_true", help="Rebuild the archived J56 idle keycap test")
    variants.add_argument("--focus", action="store_true", help="Rebuild the archived J57 focused Space test")
    variants.add_argument("--confirm", action="store_true", help="Rebuild the archived J58 Confirm test")
    variants.add_argument("--reset", action="store_true", help="Rebuild the archived J59 Reset test")
    variants.add_argument("--capture", action="store_true", help="Rebuild the archived J60 capture test")
    variants.add_argument("--steady", action="store_true", help="Rebuild the archived J61 popup animation test")
    variants.add_argument("--one-click", action="store_true", help="Rebuild the archived J62 mouse capture test")
    variants.add_argument("--edits", action="store_true", help="Rebuild the archived J63 edit planner")
    variants.add_argument("--removal", action="store_true", help="Rebuild the archived J64 removal test")
    variants.add_argument("--promotion", action="store_true", help="Rebuild J65 with the offset caret")
    variants.add_argument("--native-fields", action="store_true", help="Rebuild J66 with native field styling")
    variants.add_argument("--warning", action="store_true", help="Rebuild J67 with navigation warning handling")
    variants.add_argument("--input", action="store_true", help="Rebuild J68 with the separate extra editor")
    args = parser.parse_args()
    # Only the current test belongs at the root. Rebuilding an older variant
    # must never overwrite it or populate the root with competing downloads.
    suffixes = {"standard": "", "binding_check": "-check", "file_check": "-files",
                "control_check": "-controls", "engine_check": "-engine", "hud_check": "-hud",
                "token_check": "-tokens", "lookup_check": "-lookup", "profile_check": "-profile",
                "discovery_check": "-discovery", "native_check": "-native", "guarded_check": "-guarded",
                "map_check": "-map", "map_controls": "-map-controls", "persistence_check": "-persistence",
                "slot_probe": "-slot-memory", "local_labels": "-labels", "https_labels": "-https",
                "tint": "-tint", "idle": "-idle", "focus": "-focus", "confirm": "-confirm", "reset": "-reset",
                "capture": "-capture", "steady": "-steady", "one_click": "-one-click", "edits": "-edits",
                "removal": "-removal", "promotion": "-promotion", "native_fields": "-native-fields",
                "warning": "-warning", "input": "-input"}
    suffix = next((suffixes[k] for k, enabled in vars(args).items() if enabled), None)
    live = {"-map": 49, "-map-controls": 50, "-persistence": 51, "-slot-memory": 52,
            "-labels": 53, "-https": 54, "-tint": 55, "-idle": 56, "-focus": 57,
            "-confirm": 58, "-reset": 59, "-capture": 60, "-steady": 61, "-one-click": 62,
            "-edits": 63, "-removal": 64, "-promotion": 65, "-native-fields": 66,
            "-warning": 67, "-input": 68}.get(suffix, suffix is None)
    protected = bool(live) or args.guarded_check
    native = protected or args.native_check
    discovery = native or args.discovery_check
    dest = DEST if suffix is None else ARCHIVE / f"add-more-keybinds-jump{suffix}.vpk"
    dest.parent.mkdir(exist_ok=True)
    BUILD.mkdir(exist_ok=True)
    if run("version").decode().split()[-1] != "v0.1.150":
        raise ValueError("Use Modlock v0.1.150 to reproduce this build")
    code = script_source(args.binding_check, discovery=discovery, native=native, protected=protected, live=live)
    subprocess.run(["node", "--check"], input=code, check=True)
    revision = live_revision(live) if live else 0
    layouts = {name: patch(name, args.binding_check, memory=revision >= 53, unified=revision >= 69)
               for name in LAYOUTS}
    with tempfile.TemporaryDirectory(dir=BUILD) as tmp:
        stage = Path(tmp) / "extra_jump"
        (stage / POPUPS).mkdir(parents=True)
        for path in [SCRIPT + ".js", STYLE + ".css"]:
            target = stage / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(code if path == SCRIPT + ".js" else style_source(live=live))
        if args.file_check:
            add_file_check(stage, layouts)
        if args.control_check:
            add_control_check(stage, layouts)
        if args.engine_check:
            add_engine_check(stage, layouts)
        if live in (49, 50):
            add_map_check(stage, live=live)
        if discovery:
            add_hideout_check(stage, None, DISCOVERY_SCRIPT, native=native, protected=protected, live=live)
        if args.hud_check:
            add_hideout_check(stage, "hud_check.js", HUD_SCRIPT)
        if args.token_check:
            add_hideout_check(stage, "token_check.js", TOKEN_SCRIPT)
        if args.lookup_check:
            add_hideout_check(stage, "lookup_check.js", LOOKUP_SCRIPT)
        if args.profile_check:
            add_hideout_check(stage, "profile_check.js", PROFILE_SCRIPT)
        for name, xml in layouts.items():
            ET.fromstring(xml)
            (stage / POPUPS / f"{name}.xml").write_bytes(xml.encode())
        archive = Path(tmp) / dest.name
        run("panorama", "compile", "-o", archive, stage)
        if args.file_check:
            pack_resource(archive, CONTROL, MARKER)
        if args.profile_check or discovery:
            pack_resource(archive, PROFILE_CONTROL, PROFILE_MARKER)
        if args.token_check:
            pack_resource(archive, TOKEN_FILE, token_file())
        if live in (52, 53):
            page = SLOT_PAGE if live == 53 else PROBE_PAGE
            pack_resource(archive, page, (SOURCE / Path(page).name).read_bytes())
        verify(archive, layouts, code, args.binding_check, file_check=args.file_check,
               control_check=args.control_check, engine_check=args.engine_check, hud_check=args.hud_check,
               token_check=args.token_check, lookup_check=args.lookup_check, profile_check=args.profile_check,
               discovery=discovery, native=native, protected=protected, live=live)
        archive.replace(dest)
        print(hashlib.sha256(dest.read_bytes()).hexdigest(), dest.name)


if __name__ == "__main__":
    main()
