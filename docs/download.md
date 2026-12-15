# Download

[**Download the Jump prototype VPK**](../add-more-keybinds-jump.vpk?raw=true)

This build adds two slots to the existing **Jump / Mantle** row and binding dialog in **Settings → Keybinds → Movement**. Other actions keep their original controls. It targets Deadlock client 6913, dated December 11, 2026.

**Upgrading**

Replace the previous VPK while Deadlock is closed and keep only one version enabled. This build keeps the console layout untouched. Opening Settings leaves existing bindings in place. The game may still omit keys set through the console from the labels after a restart.

The [four-key experiment](history.md) worked in a Windows private match using console commands. PR #9 reached the menu and opened the extra fields. The latest display changes still need an in-game test.

- Follow the [installation steps](../README.md#install), then [test the editor](usage.md#verify-that-the-editor-works).
- Other mods may replace `popup_settings.vxml_c` or `citadel_popup_keybind.vxml_c`. A conflict can hide part of the interface.
- If a game update changes either layout, disable this package until both layouts have been checked.
