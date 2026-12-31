"""Check the shipped assembly and VPKs with Python's standard library and Node.

After rebuilding, review changes from
    python3 -B tests/test_build.py --snapshot > tests/build-digests.json
Run without --snapshot to test. No Modlock, game files or player data needed.
"""
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET
import zlib

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import build


def assembly():
    with tempfile.TemporaryDirectory() as directory:
        stage = Path(directory)
        (stage / build.HIDEOUT).parent.mkdir(parents=True)
        (stage / build.DISCOVERY_SCRIPT).parent.mkdir(parents=True)
        (stage / build.POPUPS).mkdir(parents=True)
        build.add_hideout_check(stage, None, build.DISCOVERY_SCRIPT, protected=True, live=True)
        return {
            "popup_settings.xml": build.patch("popup_settings", memory=True, unified=True).encode(),
            "citadel_popup_keybind.xml": build.patch("citadel_popup_keybind", unified=True).encode(),
            "hud_hideout.xml": (stage / (build.HIDEOUT + ".xml")).read_bytes(),
            "amk_discovery.js": (stage / (build.DISCOVERY_SCRIPT + ".js")).read_bytes(),
            "extra_jump.js": build.script_source(protected=True, live=True),
            "extra_jump.css": build.style_source(live=True),
            "amk_j44_control.vcfg": build.PROFILE_MARKER,
            "amk-v1.html": (build.SOURCE / "amk-v1.html").read_bytes(),
        }


def digests(files):
    packages = [*build.ROOT.glob("*.vpk"), *build.ARCHIVE.rglob("*.vpk")]
    return {
        "assembly": {name: hashlib.sha256(data).hexdigest() for name, data in files.items()},
        "packages": {p.relative_to(build.ROOT).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
                     for p in packages},
    }


def unpack(data):
    """Read Modlock's inline v1 VPKs without extracting any paths to disk."""
    magic, version, tree_size = struct.unpack_from("<III", data)
    cursor = 12
    base = cursor + tree_size
    if magic != 0x55AA1234 or version != 1 or base > len(data):
        raise ValueError("Expected a single-file VPK v1")

    def word():
        nonlocal cursor
        end = data.index(b"\0", cursor, base)
        text = data[cursor:end].decode()
        cursor = end + 1
        return text

    entry = struct.Struct("<IHHIIH")
    resources = {}
    while extension := word():
        while folder := word():
            while stem := word():
                path = f"{folder}/{stem}.{extension}"
                crc, preload, store, offset, size, tag = entry.unpack_from(data, cursor)
                cursor += entry.size
                if (path in resources or preload or store != 0x7FFF or tag != 0xFFFF
                        or cursor > base or base + offset + size > len(data)):
                    raise ValueError(f"Invalid or duplicate VPK entry {path}")
                payload = data[base + offset:base + offset + size]
                if zlib.crc32(payload) != crc:
                    raise ValueError(f"CRC mismatch for {path}")
                resources[path] = payload
    if cursor != base:
        raise ValueError("Unexpected trailing VPK directory data")
    return resources


def script_data(resource):
    # Source 2 block directory offsets are relative to the offset field itself.
    total, _, _, offset, count = struct.unpack_from("<IHHII", resource)
    for i in range(count):
        position = 8 + offset + i * 12
        tag, relative, size = struct.unpack_from("<4sII", resource, position)
        start = position + 4 + relative
        if tag == b"DATA" and start + size <= total == len(resource):
            return resource[start:start + size]
    raise ValueError("Missing or invalid compiled script DATA block")


class BuildTests(unittest.TestCase):
    maxDiff = None

    @classmethod
    def setUpClass(cls):
        cls.files = assembly()

    def test_popup_patches(self):
        settings = ET.fromstring(self.files["popup_settings.xml"])
        native = ET.fromstring(self.files["citadel_popup_keybind.xml"])
        build.verify_editor(settings, native, unified=True)
        for layout in (settings, native):
            self.assertEqual([node.get("src") for node in layout.findall(".//scripts/include")],
                             ["s2r://panorama/scripts/extra_jump.vjs"])
            styles = [node.get("src") for node in layout.findall(".//styles/include")]
            self.assertEqual(styles.count("s2r://panorama/styles/extra_jump.vcss"), 1)
        for name in ("AMKConfirm", "AMKField3", "AMKField4"):
            self.assertIsNone(settings.find(f".//*[@id='{name}']"), name)
            self.assertEqual(len(native.findall(f".//*[@id='{name}']")), 1, name)
        row = settings.find(".//CitadelSettingsKeyBinder[@id='MantleBinder']/..")
        self.assertEqual([node.get("id") for node in row],
                         ["MantleBinder", "AMKSlot3", "AMKSlot4", "AMKAdd"])
        bindings = native.find(".//*[@id='BindingsContainer']")
        for name in ("PrimaryBinding", "SecondaryBinding", "AMKField3", "AMKField4"):
            self.assertIsNotNone(bindings.find(f".//*[@id='{name}']"), name)

    def test_settings_replaces_row_editor_with_native_activation(self):
        settings = ET.fromstring(self.files["popup_settings.xml"])
        native = ET.fromstring(self.files["citadel_popup_keybind.xml"])
        archived = ET.fromstring(build.patch("popup_settings", memory=True))
        build.verify_editor(archived, native)
        with self.assertRaisesRegex(ValueError, "second editor"):
            build.verify_editor(archived, native, unified=True)
        owner = archived.find("PopupSettings")
        editor = owner.find("Panel[@id='AMKRowEditor']")
        fields = editor.find(".//*[@id='AMKRowBindings']")
        self.assertEqual([node.get("id") for node in fields if node.get("id")],
                         ["AMKBinding1", "AMKBinding2", "AMKBinding3", "AMKBinding4"])
        owner.remove(editor)
        archived.find(".//Button[@id='AMKAdd']").tag = "Panel"
        self.assertEqual(build.structure(settings), build.structure(archived))
        self.assertNotIn(b"AMKRowEditor", self.files["extra_jump.js"])

    def test_native_popup_only_adds_an_extra_reset(self):
        popup = ET.fromstring(self.files["citadel_popup_keybind.xml"])
        footer = popup.find(".//Panel[@class='Buttons']")
        extra, stock = footer[:2]
        self.assertEqual([extra.get("id"), stock.get("id")], ["AMKReset", "ResetBinding"])
        self.assertEqual(extra.get("class"), "Medium Fill AMKExtraReset")
        self.assertIsNone(extra.get("onactivate"))
        self.assertEqual(stock.get("onactivate"), "CitadelResetKeybinding()")
        for attr in ("imagesrc", "onmouseover", "onmouseout"):
            self.assertEqual(extra.get(attr), stock.get(attr))
        footer.remove(extra)
        archived = ET.fromstring(build.patch("citadel_popup_keybind"))
        self.assertEqual(build.structure(popup), build.structure(archived))

    def test_native_capture_scope_includes_fields_and_buttons(self):
        popup = ET.fromstring(self.files["citadel_popup_keybind.xml"])
        self.assertEqual(len(popup.findall(".//*[@id='BindingsContainer']")), 1)
        content = popup.find(".//*[@id='BindingsContainer']/..")
        self.assertIn("PopupContent", content.get("class", "").split())
        for name in ("AMKReset", "ResetBinding", "CancelBinding", "ConfirmBinding", "AMKConfirm"):
            buttons = popup.findall(f".//*[@id='{name}']")
            self.assertEqual(len(buttons), 1, name)
            self.assertEqual(content.findall(f".//CitadelButton[@id='{name}']"), buttons, name)

    def test_native_idle_copies_keep_capture_and_cursor_in_place(self):
        popup = ET.fromstring(self.files["citadel_popup_keybind.xml"])
        for index, name in enumerate(("Primary", "Secondary")):
            field = popup.find(f".//Panel[@id='{name}Binding']")
            self.assertIn("InputField", field.get("class").split())
            self.assertEqual(field.get("onactivate"), f"CitadelCaptureBinding({index})")
            glyph = field.find(f"CitadelKeyboardGlyph[@id='{name}DisplayGlyph']")
            copy = field.find(f"Panel[@id='AMK{name}'][@hittest='false']")
            self.assertIn("AMKOriginal", copy.get("class").split())
            self.assertLess(list(field).index(glyph), list(field).index(copy))
            self.assertLess(list(field).index(copy), list(field).index(field.find("Panel[@class='KeybinderCursor']")))
        resources = unpack(build.DEST.read_bytes())
        css = script_data(resources["panorama/styles/extra_jump.vcss_c"])
        scope = b".AMKJump #BindingsContainer .InputField.AMKIdleKey "
        self.assertIn(scope + b"CitadelKeyboardGlyph{transition-duration: 0s;opacity: 0;}", css)
        self.assertIn(scope + b".AMKOriginal{visibility: visible;}", css)
        self.assertIn(scope + b".AMKOriginal .KeyboardKeyGlyphContainer{background-color: keybindHousingBGColor;}", css)

    def test_focused_space_copy_uses_the_same_green_and_fade_as_other_slots(self):
        resources = unpack(build.DEST.read_bytes())
        css = script_data(resources["panorama/styles/extra_jump.vcss_c"])
        scope = b".AMKJump #BindingsContainer .InputField.AMKFocusKey "
        hidden = scope + b"CitadelKeyboardGlyph{transition-duration: 0s;opacity: 0;}"
        cursor = b".AMKJump #BindingsContainer .InputField.ShowCursor CitadelKeyboardGlyph"
        self.assertGreater(css.index(hidden), css.index(cursor))
        self.assertIn(scope + b".AMKOriginal{visibility: visible;opacity: 0.05;}", css)
        self.assertIn(scope + b".AMKOriginal .KeyboardKeyGlyphContainer{background-color: brandGreen;}", css)

    def test_patch_rejects_missing_or_ambiguous_anchor(self):
        stock = build.reference("popup_settings")
        for invalid in (stock.replace("MantleBinder", "OtherBinder"), stock + stock):
            with patch.object(build, "reference", return_value=invalid), self.assertRaises(ValueError):
                build.patch("popup_settings")

    def test_guarded_assembly_rejects_broken_markers(self):
        for text in ("// @original", "// @guarded", "// @endguarded", "// @guarded\n// @guarded"):
            with self.subTest(text=text), self.assertRaises(ValueError):
                build.select_variant(text, True)
        for count in (0, 1, 3):
            with self.subTest(count=count), self.assertRaises(ValueError):
                build.replace_count("marker" * count, "marker", "new", 2)
        for name in ("amk_discovery.js", "extra_jump.js"):
            script = self.files[name]
            self.assertIn(b"[Jump] J69 ", script, name)
            self.assertNotIn(b"// @", script, name)
            for version in (46, *range(48, 69)):
                self.assertNotIn(f"J{version} ".encode(), script, name)
                self.assertNotIn(f"amk{version}_".encode(), script, name)

    def test_resource_in_existing_directory(self):
        # An archive may already contain a sibling in the target folder.
        def fake_modlock(tool, verb, source, dest):
            self.assertEqual(tool, "vpk")
            if verb == "unpack":
                (dest / "cfg").mkdir(parents=True)
                (dest / "cfg/a").write_bytes(source.read_bytes())
            else:
                self.assertEqual(verb, "pack")
                dest.write_bytes((source / "cfg/a").read_bytes() + (source / "cfg/b").read_bytes())

        with tempfile.TemporaryDirectory() as tmp, patch.object(build, "run", fake_modlock):
            archive = Path(tmp) / "test.vpk"
            archive.write_bytes(b"one")
            build.pack_resource(archive, "cfg/b", b"two")
            self.assertEqual(archive.read_bytes(), b"onetwo")

    def test_hideout_adds_only_the_script(self):
        root = ET.fromstring(self.files["hud_hideout.xml"])
        self.assertEqual([n.get("src") for n in root.findall(".//scripts/include")],
                         ["s2r://panorama/scripts/amk_discovery.vjs"])
        root.remove(root.find("scripts"))
        self.assertEqual(build.structure(root), build.structure(ET.fromstring(build.hideout_source())))

    def test_archived_map_only_adds_the_observer(self):
        with tempfile.TemporaryDirectory() as directory:
            stage = Path(directory)
            (stage / build.MAP_POPUP).parent.mkdir(parents=True)
            (stage / build.MAP_SCRIPT).parent.mkdir(parents=True)
            build.add_map_check(stage, live=50)
            xml = (stage / (build.MAP_POPUP + ".xml")).read_bytes()
            observer = (stage / (build.MAP_SCRIPT + ".js")).read_bytes()
        build.verify_map_layout(xml)
        root = ET.fromstring(xml)
        self.assertEqual([n.get("src") for n in root.findall(".//scripts/include")],
                         ["s2r://panorama/scripts/amk_live_map.vjs"])
        self.assertIsNotNone(root.find(".//PopupKeybindMap//CitadelKeybindMapView[@id='KeybindMapView']"))
        root.remove(root.find("scripts"))
        self.assertEqual(build.structure(root), build.structure(ET.fromstring(build.map_source())))
        for change in (b"amk_live_map", b"UIPopupButtonClicked", b"KeyboardShapeControls"):
            with self.subTest(change=change), self.assertRaises(ValueError):
                build.verify_map_layout(xml.replace(change, b"wrong"))
        self.assertEqual(observer, (build.SOURCE / "live_map.js").read_bytes())
        for forbidden in (b"DispatchEvent", b"CitadelConCommand", b"SetPanelEvent", b"CreatePanel",
                          b"SetAttribute", b"SetHasClass", b"AddClass", b"RemoveClass", b"SetFocus"):
            self.assertNotIn(forbidden, observer)

    def test_current_package(self):
        self.assertEqual(list(build.ROOT.glob("*.vpk")), [build.DEST])
        resources = unpack(build.DEST.read_bytes())
        self.assertEqual(set(resources), {
            "panorama/layout/popups/popup_settings.vxml_c",
            "panorama/layout/popups/citadel_popup_keybind.vxml_c",
            "panorama/layout/hud_hideout.vxml_c",
            "panorama/styles/extra_jump.vcss_c",
            "panorama/scripts/extra_jump.vjs_c",
            "panorama/scripts/amk_discovery.vjs_c",
            "cfg/amk_j44_control.vcfg",
        })
        self.assertEqual(resources["cfg/amk_j44_control.vcfg"], self.files["amk_j44_control.vcfg"])
        for name in ("extra_jump", "amk_discovery"):
            packaged = script_data(resources[f"panorama/scripts/{name}.vjs_c"])
            subprocess.run(["node", "--check"], input=packaged, check=True)
            self.assertTrue(packaged == self.files[name + ".js"], f"Rebuild stale {name}.vjs_c")

    def test_https_rollback_and_tint_only_updates(self):
        original = unpack((build.ARCHIVE / "add-more-keybinds-jump-https.vpk").read_bytes())
        tint = unpack((build.ARCHIVE / "add-more-keybinds-jump-tint.vpk").read_bytes())
        idle = unpack((build.ARCHIVE / "add-more-keybinds-jump-idle.vpk").read_bytes())
        current = unpack((build.ARCHIVE / "add-more-keybinds-jump-focus.vpk").read_bytes())
        style = "panorama/styles/extra_jump.vcss_c"
        self.assertEqual(set(original), set(tint))
        self.assertEqual(set(tint), set(idle))
        self.assertEqual(set(idle), set(current))
        for path, data in original.items():
            if not path.endswith(".vjs_c"):
                self.assertTrue(data == tint[path], f"Changed J54 resource {path}")
                if path != style:
                    self.assertTrue(data == idle[path], f"Changed J55 resource {path}")
                    self.assertTrue(data == current[path], f"Changed J56 resource {path}")

        base = (build.SOURCE / "extra_jump.css").read_bytes()
        self.assertEqual(build.style_source(live=55), base)
        idle_css = base + (build.SOURCE / "idle_keys.css").read_bytes()
        self.assertEqual(build.style_source(live=56), idle_css)
        self.assertEqual(build.style_source(live=57), idle_css + (build.SOURCE / "focus_key.css").read_bytes())
        self.assertNotIn(b".AMKIdleKey", script_data(tint[style]))
        self.assertIn(b".AMKIdleKey", script_data(idle[style]))
        self.assertNotIn(b".AMKFocusKey", script_data(idle[style]))
        self.assertIn(b".AMKIdleKey", script_data(current[style]))
        self.assertIn(b".AMKFocusKey", script_data(current[style]))

        # Omitting the tint blocks must recover J54 except for version identifiers.
        module = build.module_source

        def without_tint(*args, **kwargs):
            return module(*args, **dict(kwargs, tint=False))

        def without_focus(*args, **kwargs):
            return module(*args, **dict(kwargs, focus=False))

        for name, source in (("extra_jump", build.script_source), ("amk_discovery", build.discovery_hud)):
            path = f"panorama/scripts/{name}.vjs_c"
            prior = script_data(original[path])
            self.assertTrue(prior == source(live=54), f"Archived J54 {name} changed")
            for revision, package in ((55, tint), (56, idle), (57, current)):
                packaged = script_data(package[path])
                self.assertTrue(packaged == source(live=revision), f"J{revision} {name} assembly changed")
                expected = prior.replace(b"J54", f"J{revision}".encode()).replace(
                    b"amk54_", f"amk{revision}_".encode()).replace(b"AMK54Storage", f"AMK{revision}Storage".encode())
                with patch.object(build, "module_source", side_effect=without_tint):
                    self.assertTrue(source(live=revision) == expected,
                                    f"J{revision} changed {name} outside tint blocks")
                self.assertEqual(packaged != expected, name == "extra_jump")

            # J57 must also preserve the working J56 idle behavior outside the focus blocks.
            expected = script_data(idle[path]).replace(b"J56", b"J57").replace(
                b"amk56_", b"amk57_").replace(b"AMK56Storage", b"AMK57Storage")
            with patch.object(build, "module_source", side_effect=without_focus):
                self.assertTrue(source(live=57) == expected, f"J57 changed {name} outside focus blocks")
            self.assertEqual(script_data(current[path]) != expected, name == "extra_jump")

    def test_focus_rollback_and_confirm_style(self):
        focus = unpack((build.ARCHIVE / "add-more-keybinds-jump-focus.vpk").read_bytes())
        current = unpack((build.ARCHIVE / "add-more-keybinds-jump-confirm.vpk").read_bytes())
        style = "panorama/styles/extra_jump.vcss_c"
        self.assertEqual(set(focus), set(current))
        for path, data in focus.items():
            if path != style and not path.endswith(".vjs_c"):
                self.assertTrue(data == current[path], f"Changed J57 resource {path}")

        self.assertEqual(build.style_source(live=58),
                         build.style_source(live=57) + (build.SOURCE / "confirm.css").read_bytes())
        self.assertNotIn(b".AMKConfirmReady", script_data(focus[style]))
        css = script_data(current[style])
        self.assertGreater(css.index(b".AMKConfirmReady"), css.rindex(b".AMKFocusKey"))
        self.assertIn(b".AMKJump.AMKConfirmReady #ConfirmBinding{visibility: collapse;}", css)
        self.assertIn(b".AMKJump.AMKConfirmReady #AMKConfirm{visibility: visible;}", css)
        self.assertIn(b"AMKConfirmReady", self.files["extra_jump.js"])
        self.assertIn(b"!opening.preview", self.files["extra_jump.js"])

        # The new Confirm behavior belongs exclusively to the editor.
        hud = script_data(focus["panorama/scripts/amk_discovery.vjs_c"])
        expected = hud.replace(b"J57", b"J58").replace(b"amk57_", b"amk58_")
        self.assertTrue(script_data(current["panorama/scripts/amk_discovery.vjs_c"]) == expected,
                        "Unexpected J58 HUD change")

    def assert_editor_only_change(self, previous, package, version, feature, *, stylesheet=None):
        before = unpack(previous.read_bytes())
        after = unpack(package.read_bytes())
        self.assertEqual(set(before), set(after))
        prior_version = version - 1
        prior_css = build.style_source(live=prior_version)
        extra_css = (build.SOURCE / stylesheet).read_bytes() if stylesheet else b""
        self.assertEqual(build.style_source(live=version), prior_css + extra_css)
        for path, data in before.items():
            if stylesheet and path == "panorama/styles/extra_jump.vcss_c":
                continue
            if feature == "unified" and path == "panorama/layout/popups/citadel_popup_keybind.vxml_c":
                self.assertNotIn(b"AMKExtraReset", data)
                self.assertIn(b"AMKExtraReset", after[path])
                self.assertIn(b"CitadelResetKeybinding()", after[path])
                continue
            if feature == "unified" and path == "panorama/layout/popups/popup_settings.vxml_c":
                self.assertIn(b"AMKRowEditor", data)
                self.assertNotIn(b"AMKRowEditor", after[path])
                for entry in (b"MantleBinder", b"AMKSlot3", b"AMKSlot4", b"AMKAdd"):
                    self.assertIn(entry, after[path])
                continue
            if not path.endswith(".vjs_c"):
                self.assertTrue(data == after[path], f"Changed J{prior_version} resource {path}")

        module = build.module_source

        def without_feature(*args, **kwargs):
            kwargs[feature] = False
            return module(*args, **kwargs)

        for name, source in (("extra_jump", build.script_source), ("amk_discovery", build.discovery_hud)):
            path = f"panorama/scripts/{name}.vjs_c"
            prior = script_data(before[path])
            current = script_data(after[path])
            self.assertTrue(prior == source(live=prior_version), f"Archived J{prior_version} {name} changed")
            self.assertTrue(current == source(live=version), f"Stale J{version} {name}")
            expected = prior
            for pattern in ("J{}", "amk{}_", "AMK{}Storage"):
                expected = expected.replace(pattern.format(prior_version).encode(), pattern.format(version).encode())
            with patch.object(build, "module_source", side_effect=without_feature):
                self.assertTrue(source(live=version) == expected, f"J{version} changed {name} outside {feature} blocks")
            self.assertEqual(current != expected, name == "extra_jump")

    def test_confirm_rollback_and_reset_only_change(self):
        self.assert_editor_only_change(build.ARCHIVE / "add-more-keybinds-jump-confirm.vpk",
                                       build.ARCHIVE / "add-more-keybinds-jump-reset.vpk", 59, "reset")

    def test_reset_rollback_and_capture_only_change(self):
        self.assert_editor_only_change(build.ARCHIVE / "add-more-keybinds-jump-reset.vpk",
                                       build.ARCHIVE / "add-more-keybinds-jump-capture.vpk", 60, "capture")

    def test_capture_rollback_and_scoped_popup_animation(self):
        previous = build.ARCHIVE / "add-more-keybinds-jump-capture.vpk"
        steady = build.ARCHIVE / "add-more-keybinds-jump-steady.vpk"
        self.assert_editor_only_change(previous, steady, 61, "steady", stylesheet="steady_capture.css")
        layout = ET.fromstring(self.files["citadel_popup_keybind.xml"])
        popup = layout.find("PopupKeybind")
        self.assertIn("PopupPanel", popup.get("class", "").split())
        for name in ("PopupBackground", "PopupBackgroundShadow", "PopupContent"):
            self.assertEqual(len(popup.findall(f"./Panel[@class='{name}']")), 1)
        styles = [node.get("src") for node in layout.findall("./styles/include")]
        self.assertEqual(styles[-2:], ["s2r://panorama/styles/popups/citadel_popup_keybind.vcss",
                                       "s2r://panorama/styles/extra_jump.vcss"])

        # The first four bytes of each compiled stylesheet DATA block vary
        # with the contents. Compare the complete rule text after that prefix.
        path = "panorama/styles/extra_jump.vcss_c"
        before = script_data(unpack(previous.read_bytes())[path])[4:]
        after = script_data(unpack(steady.read_bytes())[path])[4:]
        scope = b"PopupKeybind.PopupPanel.AMKSteadyCapture"
        selectors = [scope, scope + b" .PopupBackground", scope + b" .PopupBackgroundShadow"]
        self.assertNotIn(b"AMKSteadyCapture", before)
        self.assertEqual(after, before + b",".join(selectors) + b"{animation-name: none;}")

    def test_steady_rollback_and_one_click_feedback(self):
        previous = build.ARCHIVE / "add-more-keybinds-jump-steady.vpk"
        current = build.ARCHIVE / "add-more-keybinds-jump-one-click.vpk"
        self.assert_editor_only_change(previous, current, 62, "oneclick", stylesheet="capture_feedback.css")
        path = "panorama/styles/extra_jump.vcss_c"
        before = script_data(unpack(previous.read_bytes())[path])[4:]
        after = script_data(unpack(current.read_bytes())[path])[4:]
        selectors = [f".AMKJump #AMKField{slot}.ShowCursor .AMKCap.{state}".encode()
                     for state in ("AMKConflictKey", "AMKMouseKey") for slot in (3, 4)]
        self.assertEqual(after, before + b",".join(selectors) + b"{transition-duration: 0s;opacity: 1;}")

    def test_one_click_rollback_and_jump_plan(self):
        previous = build.ARCHIVE / "add-more-keybinds-jump-one-click.vpk"
        current = build.ARCHIVE / "add-more-keybinds-jump-edits.vpk"
        self.assert_editor_only_change(previous, current, 63, "plan")

    def test_edits_rollback_and_confirmed_removal(self):
        previous = build.ARCHIVE / "add-more-keybinds-jump-edits.vpk"
        current = build.ARCHIVE / "add-more-keybinds-jump-removal.vpk"
        self.assert_editor_only_change(previous, current, 64, "removal")

    def test_removal_rollback_and_promotion(self):
        previous = build.ARCHIVE / "add-more-keybinds-jump-removal.vpk"
        current = build.ARCHIVE / "add-more-keybinds-jump-promotion.vpk"
        self.assert_editor_only_change(previous, current, 65, "promotion", stylesheet="caret.css")

    def test_shared_cursor_markup_and_archived_j65_offset(self):
        for layout in (build.patch("popup_settings", memory=True), self.files["citadel_popup_keybind.xml"]):
            tree = ET.fromstring(layout)
            for slot in (3, 4):
                field = tree.find(f".//*[@id='AMKField{slot}']")
                value = field.find("Panel[@class='AMKInputValue']")
                self.assertEqual([node.get("class") for node in value], ["AMKCap", "KeybinderCursor"])
                self.assertEqual(value[0].get("id"), f"AMKDisplay{slot}")

        def compiled(package):
            path = "panorama/styles/extra_jump.vcss_c"
            return script_data(unpack(package.read_bytes())[path])[4:]

        before = compiled(build.ARCHIVE / "add-more-keybinds-jump-removal.vpk")
        def selectors(*classes):
            return b",".join(f".AMKJump #AMKField{slot}.ShowCursor .{cls}".encode()
                             for cls in classes for slot in (3, 4))

        # Preserve all prior blink and conflict rules. Only selected extra fields
        # get the layout change. Empty fields have no visible glyph to offset.
        self.assertEqual(compiled(build.ARCHIVE / "add-more-keybinds-jump-promotion.vpk"), before +
                         selectors("AMKInputValue") + b"{flow-children: right;}" +
                         selectors("KeyboardKeyGlyphContainer", "MouseButtonGlyphContainer") +
                         b"{margin-left: 4.5px;margin-right: 3px;}")

    def test_native_fields_keep_j65_behavior_and_share_the_selected_key_fade(self):
        previous = unpack((build.ARCHIVE / "add-more-keybinds-jump-promotion.vpk").read_bytes())
        current = unpack((build.ARCHIVE / "add-more-keybinds-jump-native-fields.vpk").read_bytes())
        style = "panorama/styles/extra_jump.vcss_c"
        self.assertEqual(set(current), set(previous))
        for path, data in previous.items():
            if path.endswith(".vjs_c"):
                expected = script_data(data)
                for prefix in (b"J", b"amk", b"AMK"):
                    expected = expected.replace(prefix + b"65", prefix + b"66")
                self.assertTrue(script_data(current[path]) == expected, path)
            elif path != style:
                self.assertTrue(current[path] == data, path)

        # J61 is the last stylesheet before the full-opacity exceptions.
        # Compare compiled rules as well as the two editor layouts above.
        base = unpack((build.ARCHIVE / "add-more-keybinds-jump-steady.vpk").read_bytes())
        css = script_data(current[style])[4:]
        self.assertTrue(css == script_data(base[style])[4:])
        self.assertIn(b".AMKInputValue{height: 100%;width: fit-children;horizontal-align: center;}", css)
        self.assertIn(b".AMKExtra .AMKCap{transition-property: opacity;transition-duration: 0.25s;}", css)
        self.assertIn(b".AMKExtra .InputField.ShowCursor .AMKCap,"
                      b".AMKJump #BindingsContainer .InputField.ShowCursor CitadelKeyboardGlyph{opacity: 0.05;}", css)
        self.assertIn(b"#AMKRowBindings .ShowCursor .KeybinderCursor{visibility: visible;}", css)
        self.assertIn(b"animation-name: AMKCursorBlink;animation-duration: 0.5s;"
                      b"animation-direction: alternate-reverse;animation-iteration-count: infinite;", css)
        for face in (b"KeyboardKeyGlyphContainer", b"MouseGlyphBackground"):
            self.assertIn(b".AMKExtra .ShowCursor .AMKCap ." + face, css)
            for host in (b"#BindingsContainer", b"#AMKRowBindings"):
                self.assertIn(host + b" .AMKConflictKey ." + face, css)

    def test_native_fields_rollback_and_capture_warning(self):
        previous = build.ARCHIVE / "add-more-keybinds-jump-native-fields.vpk"
        current = build.ARCHIVE / "add-more-keybinds-jump-warning.vpk"
        self.assert_editor_only_change(previous, current, 67, "warning")

    def test_warning_rollback_and_input_fix(self):
        previous = build.ARCHIVE / "add-more-keybinds-jump-warning.vpk"
        current = build.ARCHIVE / "add-more-keybinds-jump-input.vpk"
        self.assert_editor_only_change(previous, current, 68, "input_fix")

    def test_input_rollback_and_unified_editor(self):
        previous = build.ARCHIVE / "add-more-keybinds-jump-input.vpk"
        self.assert_editor_only_change(previous, build.DEST, 69, "unified", stylesheet="unified.css")

    def test_local_labels_rollback_and_unchanged_resources(self):
        archived = unpack((build.ARCHIVE / "add-more-keybinds-jump-labels.vpk").read_bytes())
        current = unpack((build.ARCHIVE / "add-more-keybinds-jump-https.vpk").read_bytes())
        self.assertEqual(set(archived), set(current) | {"panorama/amk-v1.html"})
        self.assertEqual(archived["panorama/amk-v1.html"], self.files["amk-v1.html"])
        for path, data in current.items():
            if not path.endswith(".vjs_c"):
                self.assertTrue(data == archived[path], f"Changed J53 resource {path}")
        for name, source in (("extra_jump", build.script_source), ("amk_discovery", build.discovery_hud)):
            path = f"panorama/scripts/{name}.vjs_c"
            packaged = script_data(archived[path])
            self.assertTrue(packaged == source(live=53), f"Archived J53 {name} changed")
            self.assertNotIn(b"https://", packaged)
            if name == "extra_jump":
                self.assertEqual(packaged.count(b"file:///panorama/amk-v1.html"), 1)
            old = packaged.replace(b"J53 ", b"J54 ").replace(b"amk53_", b"amk54_")
            # Only the storage transport and experiment identifiers change.
            boundary = b"    var panel = $.GetContextPanel();"
            before = old.split(boundary, 1)
            after = script_data(current[path]).split(boundary, 1)
            if name == "extra_jump":
                self.assertEqual(len(before), 2)
            self.assertTrue(before[-1] == after[-1], f"J54 {name} behavior changed outside storage")

    def test_https_memory_is_confined_to_settings(self):
        editor = self.files["extra_jump.js"]
        hud = self.files["amk_discovery.js"]
        self.assertEqual(editor.count(b"memoryWatch(row, layer, sync, editing);"), 1)
        endpoint = b'"https://ghempy53.github.io/deadlock-add-more-keybinds-mod/amk-v1.html"'
        self.assertEqual(editor.count(endpoint), 1)
        self.assertIn(endpoint, self.files["amk-v1.html"])
        self.assertEqual(editor.count(b".SetURL("), 2)
        for token in (b"jumpSlotProbe", b"amk-j52.html", b"file:///panorama/amk-v1.html",
                      b"https://", b"http://", b"javascript:"):
            self.assertNotIn(token, editor.replace(endpoint, b""))
            self.assertNotIn(token, hud)
        for token in (b"memoryAccount", b"memoryWatch", b"amk-v1.html", b"CitadelHTMLPanel"):
            self.assertNotIn(token, hud)
        for name in ("slot_memory.js", "slot_account.js", "amk-v1.html"):
            module = (build.SOURCE / name).read_bytes()
            for token in (b"CitadelConCommand", b"DispatchEvent", b"+in_mantle", b"fetch(", b"XMLHttpRequest"):
                self.assertNotIn(token, module)
        settings = ET.fromstring(self.files["popup_settings.xml"])
        owner = settings.find("PopupSettings")
        anchors = owner.findall("./CitadelUserName[@id='AMKLocalAccount']")
        self.assertEqual(len(anchors), 1)
        anchor = anchors[0]
        self.assertEqual(anchor.get("accountid"), "local")
        for attr in ("hittest", "hittestchildren", "acceptsfocus"):
            self.assertEqual(anchor.get(attr), "false")
        self.assertIn("visibility: collapse", anchor.get("style"))
        owner.remove(anchor)
        without_memory = ET.fromstring(build.patch("popup_settings", unified=True))
        self.assertEqual(build.structure(settings), build.structure(without_memory))

    def test_archived_slot_probe_is_confined_to_settings(self):
        archived = unpack((build.ARCHIVE / "add-more-keybinds-jump-slot-memory.vpk").read_bytes())
        current = unpack((build.ARCHIVE / "add-more-keybinds-jump-tint.vpk").read_bytes())
        self.assertEqual(set(archived) - {"panorama/amk-j52.html"}, set(current))
        for path, payload in archived.items():
            if not path.endswith((".vjs_c", "popup_settings.vxml_c", ".html")):
                self.assertTrue(payload == current[path], f"Changed J52 resource {path}")
        self.assertEqual(archived["panorama/amk-j52.html"], (build.SOURCE / "amk-j52.html").read_bytes())
        for name, source in (("extra_jump", build.script_source), ("amk_discovery", build.discovery_hud)):
            packaged = script_data(archived[f"panorama/scripts/{name}.vjs_c"])
            self.assertTrue(packaged == source(live=52), f"Archived J52 {name} changed")
            self.assertEqual([line.strip() for line in packaged.splitlines() if b"CitadelConCommand" in line],
                             [line.strip() for line in self.files[name + ".js"].splitlines() if b"CitadelConCommand" in line])

        def commands(js):
            return [line.strip() for line in js.splitlines() if b"CitadelConCommand" in line]

        editor = build.script_source(live=52)
        hud = build.discovery_hud(live=52)
        self.assertEqual(editor.count(b"jumpSlotProbe(panel);"), 1)
        self.assertIn(b'Four-field editor attached to Jump / mantle.");\n        try { jumpSlotProbe(panel); }', editor)
        self.assertIn(b"s2r://panorama/amk-j52.html", editor)
        for token in (b"jumpSlotProbe", b"amk-j52.html", b"CitadelHTMLPanel"):
            self.assertNotIn(token, hud)
        probe = (build.SOURCE / "slot_probe.js").read_bytes()
        allowed = b'"https://ghempy53.github.io/deadlock-add-more-keybinds-mod/amk-j52.html"'
        self.assertEqual(probe.count(allowed), 1)
        for payload in (probe.replace(allowed, b""), archived["panorama/amk-j52.html"]):
            for token in (b"CitadelConCommand", b"DispatchEvent", b"amk_jump_keys", b"+in_mantle",
                          b"http://", b"https://", b"javascript:", b"fetch(", b"XMLHttpRequest"):
                self.assertNotIn(token, payload)
        for name, source in (("extra_jump.js", build.script_source), ("amk_discovery.js", build.discovery_hud)):
            script = self.files[name]
            for token in (b"jumpCheckpoint", b"key_findbinding", b"AMK51_", b"host_writeconfig",
                          b"writekeybindings", b"mapAtSample", b"KeybindMapView"):
                self.assertNotIn(token, script, name)
            # J50 was the last guarded editor without the J51 save trace.
            self.assertEqual(commands(script), commands(source(live=50)), name)

    def test_archived_persistence_trace_is_read_only(self):
        archived = unpack((build.ARCHIVE / "add-more-keybinds-jump-persistence.vpk").read_bytes())
        current = unpack((build.ARCHIVE / "add-more-keybinds-jump-slot-memory.vpk").read_bytes())
        self.assertEqual(set(archived), set(current) - {"panorama/amk-j52.html"})
        for path, data in archived.items():
            if not path.endswith(".vjs_c"):
                self.assertTrue(data == current[path], f"Changed J51 resource {path}")
        for name, source in (("extra_jump", build.script_source), ("amk_discovery", build.discovery_hud)):
            script = script_data(archived[f"panorama/scripts/{name}.vjs_c"])
            self.assertTrue(script == source(live=51), f"Archived J51 {name} assembly changed")
            for forbidden in (b"host_writeconfig", b"writekeybindings", b"mapAtSample", b"KeybindMapView"):
                self.assertNotIn(forbidden, script, name)
            commands = [line.strip() for line in script.splitlines() if b"CitadelConCommand" in line]
            self.assertEqual(commands[:3], [
                b'$.DispatchEvent("CitadelConCommand", tag + "_BEGIN");',
                b'$.DispatchEvent("CitadelConCommand", "key_findbinding +in_mantle");',
                b'$.DispatchEvent("CitadelConCommand", tag + "_END");',
            ])
            original = source(live=50)
            self.assertEqual(commands[3:], [line.strip() for line in original.splitlines()
                                            if b"CitadelConCommand" in line])
        with self.assertRaises(ValueError):
            build.map_script(True)

    def test_archived_map_and_unchanged_editor(self):
        previous = unpack((build.ARCHIVE / "add-more-keybinds-jump-map.vpk").read_bytes())
        current = unpack((build.ARCHIVE / "add-more-keybinds-jump-map-controls.vpk").read_bytes())
        self.assertEqual(set(previous), set(current))
        for path, payload in previous.items():
            if not path.endswith(".vjs_c"):
                self.assertTrue(payload == current[path], f"Changed J49 resource {path}")
        for name, source in (("extra_jump", build.script_source), ("amk_discovery", build.discovery_hud)):
            packaged = script_data(previous[f"panorama/scripts/{name}.vjs_c"])
            self.assertIn(b"[Jump] J49 ", packaged)
            self.assertTrue(packaged == source(live=49), f"Archived J49 {name} assembly changed")
            updated = packaged.replace(b"J49 ", b"J50 ").replace(b"amk49_", b"amk50_")
            archived = script_data(current[f"panorama/scripts/{name}.vjs_c"])
            self.assertTrue(updated == archived == source(live=50), f"Archived J50 {name} changed")
        self.assertTrue(script_data(current["panorama/scripts/amk_live_map.vjs_c"]) == build.map_script(50))
        observer = script_data(previous["panorama/scripts/amk_live_map.vjs_c"])
        self.assertTrue(observer == build.map_script(49), "Archived J49 observer changed")
        with self.assertRaises(ValueError):
            build.map_script(47)

    def test_guarded_archive_and_unchanged_ui(self):
        previous = unpack((build.ARCHIVE / "add-more-keybinds-jump-guarded.vpk").read_bytes())
        current = unpack((build.ARCHIVE / "add-more-keybinds-jump-slot-memory.vpk").read_bytes())
        self.assertEqual(set(previous), set(current) - {"panorama/amk-j52.html"})
        for name, source in (("extra_jump", build.script_source), ("amk_discovery", build.discovery_hud)):
            packaged = script_data(previous[f"panorama/scripts/{name}.vjs_c"])
            self.assertIn(b"[Jump] J48 ", packaged)
            self.assertTrue(packaged == source(protected=True), f"Archived J48 {name} assembly changed")
        for path, data in previous.items():
            if not path.endswith(".vjs_c"):
                self.assertTrue(data == current[path], f"Changed J48 resource {path}")

    def test_previous_native_build_still_matches(self):
        resources = unpack((build.ARCHIVE / "add-more-keybinds-jump-native.vpk").read_bytes())
        for name, source in (("extra_jump", build.script_source), ("amk_discovery", build.discovery_hud)):
            packaged = script_data(resources[f"panorama/scripts/{name}.vjs_c"])
            self.assertTrue(packaged == source(native=True), f"Archived {name} assembly changed")

    def test_reviewed_digests(self):
        expected = json.loads(Path(__file__).with_name("build-digests.json").read_text())
        self.assertEqual(digests(self.files), expected)


if __name__ == "__main__":
    if sys.argv[1:] == ["--snapshot"]:
        print(json.dumps(digests(assembly()), sort_keys=True, indent=2))
    else:
        unittest.main()
