# Add More Keybinds for Deadlock

Open **Settings → Keybinds → Movement** to assign up to **four keys to Jump / mantle**. Other actions keep their usual slots. Across Keybinds, a dark inset highlights the key under your pointer.

**Choose unused keys.** The two extra slots use console bindings. After a restart, a key may still work even when its slot is blank. Saving over it can replace another command.

## Install on Windows

The [J51 test build](docs/download.md) compares Jump keys after a save and after a restart. It asks Deadlock to print the current Jump bindings in F7. The extra keys worked in the [previous test](docs/history.md#j50-windows-save-in-the-hideout), but the player reported losing them after restarting. [Read the Windows check before editing](docs/binding-research.md#one-windows-check).

1. Close Deadlock and move any previous Jump VPK outside the game folders.
2. Download [`add-more-keybinds-jump-persistence.vpk` from main](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/raw/main/add-more-keybinds-jump-persistence.vpk).
3. Copy it into `game\citadel\addons` under the previous Jump filename or a free numbered name such as `pak91_dir.vpk`. Keep only one copy.

To uninstall, close the game and move that VPK out of the folder. Saved bindings remain active.

[Use or clear extra keys](docs/usage.md) · [Compatibility and rollback](docs/download.md) · [Development notes](docs/README.md)
