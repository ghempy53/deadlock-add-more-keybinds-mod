# Jump with four keys

Open **Settings → Keybinds → Movement** and hover over **Jump / mantle**. The first two keys use Deadlock’s regular settings. The extra keys use console bindings shared across heroes. The editor remembers keys you confirm during the current session. **A blank field can still have a working console binding.** In the [Windows test](history.md#windows-test-after-pr-13), both saved extra keys still worked after restarting, but neither appeared in Settings.

| Keys shown | What to expect |
| --- | --- |
| One | Deadlock’s original **+** adds a second key. |
| Two | **+** opens **Bind Hotkey** with field 3 selected. |
| Three | **+** opens **Bind Hotkey** with field 4 selected. |
| Four | Hovering shows the row's Reset button in place of **+**. Click a key to open the dialog. |

The row hides Reset while it shows fewer than four keys. Click an original key to access Deadlock’s Reset inside Bind Hotkey.

## Set extra keys

1. Click **+** and wait for the green outline in **Bind Hotkey**.
2. Press a free key. Its label should appear in the selected field.
3. Choose **Confirm** to apply the change or **Cancel** to discard it.

The **+** opens a four-field editor with the first two keys locked. It accepts letters, digits, Space and Backspace. Empty extra fields stay blank when you move between them.

Select a filled field to edit it. The current key appears faint green behind the blinking cursor and goes gray when you move to another field. Press a new key to replace it. **Backspace** assigns Backspace. Use the trash button to clear the field.

If any of the four fields share a key, the key under the cursor fades to faint red. The other copies stay solid red and **Confirm** stays disabled. Replace or clear the duplicate. **Cancel** discards the draft.

When another action conflicts, its name appears below the red key if available. A key used only for a Shop, spectator or replay shortcut can also be used for Jump. For example, Backspace can still search for items while the Shop is open. A separate gameplay binding on the same key can still conflict.

If the editor receives a key it can't use, **Unsupported key** appears under that field. **Confirm** stays disabled until you replace or clear every rejected selection. The **+** editor only sees typed characters. Keys that produce no text may give no feedback there.

In this editor, **Reset** clears the visible extra fields and any warnings for review. **Cancel** discards the change. **Confirm** removes the previously displayed extra bindings and leaves the first two keys alone.

Click either original key to open Deadlock’s binding dialog. Use this route to edit the original pair or to capture mouse buttons 3–5 or a wheel direction in an extra field. Selecting an extra field locks the original keys and Reset until you close the dialog.

**Use a free key for extra slots.** Deadlock can give a native binding priority over a console binding without a warning. On the tested Windows build, Settings cannot read console-only assignments. Confirming a key can replace a hidden console command. Switching heroes can also change which actions share a key.

## Change or remove a key

Open Jump, select an extra field and press a replacement key, or click its trash icon. **Confirm** removes the old console command. If one extra remains, it moves into field 3. Disabling the VPK leaves saved console bindings in place.

A key without a label may still work after restarting. Avoid replacing a key whose console command has changed since the label appeared.

## Test without saving

With Space and J assigned, click **J** in the Jump row. Click slot 3 and check that J goes gray. Press **J**. Slot 3 should show faint red behind the cursor while slot 2 shows solid red. Press **Backspace** in slot 3. If Backspace is only used for Shop search, the warning should clear. If W is assigned to Move forward, click slot 4 and press **W**. The warning should name Move forward. Choose **Cancel**. The row should still show Space and J.

## Verify that the editor works

Replace the previous VPK and launch Deadlock with only one copy of the mod enabled. Check that the main menu loads before opening Settings. After a restart, [previously assigned keys](history.md) may still work even when slots 3 and 4 look empty. You can check them without changing any bindings.

For a save test, use a free key in a private match. Confirm one extra key, verify Jump on each assigned key, then reopen Settings and check the labels. Removing just the new key should leave the other bindings intact.
