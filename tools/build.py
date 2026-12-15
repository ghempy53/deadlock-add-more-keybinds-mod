"""Patch the settings, dialog and console layouts and round-trip the Jump VPK."""

import hashlib
import os
from pathlib import Path
import shutil
import string
import subprocess
import tempfile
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
    "console": "56399b5e5cd94674f78b691d54579d747fa5f6ff82910ea9cc7ef405a6df639f",
}
POPUPS = "panorama/layout/popups"
CLI = os.environ.get("MODLOCK") or shutil.which("modlock") or str(ROOT / ".tools" / "modlock")
SCRIPT = "panorama/scripts/extra_jump"
CONSOLE_SCRIPT = "panorama/scripts/jump_console"
STYLE = "panorama/styles/extra_jump"


def layout_path(name):
    return "panorama/layout/console" if name == "console" else f"{POPUPS}/{name}"


def run(*args):
    return subprocess.check_output(
        [CLI, *args], env={**os.environ, "MODLOCK_NO_UPDATE_CHECK": "1"}
    )


def reference(name):
    cached = BUILD / "reference" / f"{name}.xml"
    if cached.exists():
        data = cached.read_bytes()
    else:
        game = "core" if name == "console" else "citadel"
        url = f"https://raw.githubusercontent.com/SteamTracking/GameTracking-Deadlock/{REV}/game/{game}/pak01_dir/{layout_path(name)}.xml"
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


def patch(name):
    xml = reference(name)
    if name == "console":
        return insert_after(xml, "</styles>", f'<scripts><include src="s2r://{CONSOLE_SCRIPT}.vjs" /></scripts>')
    field = string.Template((SOURCE / "editor.xml").read_text(encoding="utf-8"))
    gap = '<Panel class="ColGap AMKExtra" />'
    fields = [field.substitute(slot=n) for n in range(1, 5)]
    if name == "popup_settings":
        marker = '<CitadelSettingsKeyBinder id="MantleBinder" bind="Mantle" />'
        row = string.Template((SOURCE / "jump-row.xml").read_text(encoding="utf-8"))
        xml = insert_after(xml, marker, "".join(row.substitute(slot=n) for n in (3, 4)) +
                           '<Button id="AMKAdd" hittestchildren="false">'
                           '<Label class="ExpandSecondary" text="+" /></Button>')
        # Share the same field markup, but keep this dialog out of the row.
        editor = string.Template((SOURCE / "row-editor.xml").read_text(encoding="utf-8"))
        xml = xml.replace("</PopupSettings>", editor.substitute(fields=gap.join(fields)) + "</PopupSettings>")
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


def verify(archive, expected):
    def decompile(path):
        return run("panorama", "decompile", "--archive", archive, path)

    listing = run("vpk", "list", archive).decode()
    print(listing.strip())
    entries = [line.split(maxsplit=1)[-1] for line in listing.splitlines() if line.strip()]
    files = [layout_path(name) + ".vxml_c" for name in LAYOUTS] + [SCRIPT + ".vjs_c", CONSOLE_SCRIPT + ".vjs_c", STYLE + ".vcss_c"]
    if sorted(entries) != sorted(files):
        raise ValueError(f"Unexpected package contents: {entries}")
    for name, xml in expected.items():
        layout = ET.fromstring(decompile(layout_path(name) + ".vxml_c"))
        if structure(layout) != structure(ET.fromstring(xml)):
            raise ValueError(f"Compiled {name} does not match patched layout")
    for script in (SCRIPT, CONSOLE_SCRIPT):
        code = (SOURCE / (Path(script).name + ".js")).read_bytes()
        if decompile(script + ".vjs_c").rstrip(b"\n") != code.rstrip(b"\n"):
            raise ValueError(f"{script} changed during compilation")
    css = decompile(STYLE + ".vcss_c")
    if b".AMKSlot" not in css or b".AMKJump" not in css:
        raise ValueError("Style rules missing from VPK")


def main():
    BUILD.mkdir(exist_ok=True)
    if run("version").decode().split()[-1] != "v0.1.150":
        raise ValueError("Use Modlock v0.1.150 to reproduce this build")
    for script in (SCRIPT, CONSOLE_SCRIPT):
        subprocess.run(["node", "--check", SOURCE / (Path(script).name + ".js")], check=True)
    layouts = {name: patch(name) for name in LAYOUTS}
    with tempfile.TemporaryDirectory(dir=BUILD) as tmp:
        stage = Path(tmp) / "extra_jump"
        (stage / POPUPS).mkdir(parents=True)
        for name, xml in layouts.items():
            ET.fromstring(xml)
            (stage / (layout_path(name) + ".xml")).write_bytes(xml.encode())
        for path in [SCRIPT + ".js", CONSOLE_SCRIPT + ".js", STYLE + ".css"]:
            target = stage / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes((SOURCE / target.name).read_bytes())
        archive = Path(tmp) / DEST.name
        run("panorama", "compile", "-o", archive, stage)
        verify(archive, layouts)
        archive.replace(DEST)
        print(hashlib.sha256(DEST.read_bytes()).hexdigest(), DEST.name)


if __name__ == "__main__":
    main()
