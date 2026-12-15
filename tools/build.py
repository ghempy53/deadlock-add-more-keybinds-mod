"""Build and round-trip the Jump VPK without a local game installation."""

import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import urllib.request
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "src"
BUILD = ROOT / "build"
DEST = ROOT / "dist" / "add-more-keybinds-jump.vpk"
REV = "f01138fa6ce761352d3e3cc76661d6b9731602ad"
DIGEST = "d5cbaa1120a7dd5e7f58849c4521b185a772835f4f55e81329c47a9a8078b4ee"
LAYOUT = "panorama/layout/popups/popup_settings.xml"
URL = f"https://raw.githubusercontent.com/SteamTracking/GameTracking-Deadlock/{REV}/game/citadel/pak01_dir/{LAYOUT}"
CLI = os.environ.get("MODLOCK") or shutil.which("modlock") or str(ROOT / ".tools" / "modlock")
SCRIPT = "panorama/scripts/extra_jump"
STYLE = "panorama/styles/extra_jump"
PACKED_LAYOUT = LAYOUT.replace(".xml", ".vxml_c")
FILES = [PACKED_LAYOUT, SCRIPT + ".vjs_c", STYLE + ".vcss_c"]


def run(*args):
    return subprocess.check_output(
        [CLI, *args], env={**os.environ, "MODLOCK_NO_UPDATE_CHECK": "1"}
    )


def reference():
    cached = BUILD / "reference" / "popup_settings.xml"
    if cached.exists():
        data = cached.read_bytes()
    else:
        with urllib.request.urlopen(URL, timeout=40) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != DIGEST:
        raise ValueError("Unexpected settings layout. Review the new game version first.")
    if not cached.exists():
        cached.parent.mkdir(parents=True, exist_ok=True)
        cached.write_bytes(data)
    return data.decode("utf-8")


def patch(xml):
    # Retain the original source, including the casing of Panorama attributes.
    def replace_once(text, needle, replacement):
        if text.count(needle) != 1:
            raise ValueError(f"Expected one occurrence of {needle}")
        return text.replace(needle, replacement)

    row = (SOURCE / "jump-row.xml").read_text(encoding="utf-8")
    overlay = (SOURCE / "editor.xml").read_text(encoding="utf-8")
    marker = '<CitadelSettingsKeyBinder id="MantleBinder" bind="Mantle" />'
    if xml.count(marker) != 1:
        raise ValueError("Cannot locate the Jump row")
    end_tag = "</PopupSettingsSettingsRow>"
    end = xml.index(end_tag, xml.index(marker)) + len(end_tag)
    xml = xml[:end] + "\n" + row + xml[end:]
    xml = replace_once(xml, "</PopupSettings>", overlay + "</PopupSettings>")
    includes = (
        '<include src="s2r://' + STYLE + '.vcss" />\n</styles>\n'
        '<scripts><include src="s2r://' + SCRIPT + '.vjs" /></scripts>'
    )
    return replace_once(xml, "</styles>", includes)


def structure(element):
    return (element.tag, element.attrib, [structure(child) for child in element])


def verify(archive, expected):
    # Round-trip the package, including the original game's entire settings tree.
    def decompile(path):
        return run("panorama", "decompile", "--archive", archive, path)

    listing = run("vpk", "list", archive).decode()
    print(listing.strip())
    entries = [line.split(maxsplit=1)[-1] for line in listing.splitlines() if line.strip()]
    if sorted(entries) != sorted(FILES):
        raise ValueError(f"Unexpected package contents: {entries}")
    layout = ET.fromstring(decompile(PACKED_LAYOUT))
    if structure(layout) != structure(ET.fromstring(expected)):
        raise ValueError("Compiled layout no longer matches patched settings")
    code = (SOURCE / "extra_jump.js").read_bytes()
    if decompile(SCRIPT + ".vjs_c").rstrip(b"\n") != code.rstrip(b"\n"):
        raise ValueError("JavaScript changed during compilation")
    css = decompile(STYLE + ".vcss_c")
    if b"#AMKCard" not in css or b"#AMKJumpStrip" not in css:
        raise ValueError("Style rules missing from VPK")


def main():
    BUILD.mkdir(exist_ok=True)
    if run("version").decode().split()[-1] != "v0.1.150":
        raise ValueError("Use Modlock v0.1.150 to reproduce this build")
    subprocess.run(["node", "--check", SOURCE / "extra_jump.js"], check=True)
    xml = patch(reference())
    ET.fromstring(xml)
    # A fresh staging area prevents stray files from being packed.
    with tempfile.TemporaryDirectory(dir=BUILD) as tmp:
        stage = Path(tmp) / "extra_jump"
        for path in [LAYOUT, SCRIPT + ".js", STYLE + ".css"]:
            target = stage / path
            target.parent.mkdir(parents=True, exist_ok=True)
            content = xml.encode("utf-8") if path == LAYOUT else (SOURCE / target.name).read_bytes()
            target.write_bytes(content)
        archive = Path(tmp) / DEST.name
        run("panorama", "compile", "-o", archive, stage)
        verify(archive, xml)
        DEST.parent.mkdir(exist_ok=True)
        archive.replace(DEST)
        print(hashlib.sha256(DEST.read_bytes()).hexdigest(), DEST.name)


if __name__ == "__main__":
    main()
