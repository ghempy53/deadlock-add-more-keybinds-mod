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

The **+** opens a four-field editor with the first two keys locked. It accepts letters, digits and Space. Empty extra fields stay blank when you move between them.

When a Jump field starts listening, the previous keycap disappears. Switching fields without typing restores it.

If two extra fields use the same key, both turn red and **Confirm** stays disabled. The cursor blinks just after the conflicting key in the selected field. Press **Backspace** and type a replacement without clicking again. The trash button still clears the field. Nothing is saved until you confirm.

If the editor receives a key it can't use, **Unsupported key** appears under that field. **Confirm** stays disabled until you replace or clear every rejected selection. The **+** editor only sees typed characters. Keys that produce no text may give no feedback there.

In this editor, **Reset** clears the visible extra fields and any warnings for review. **Cancel** discards the change. **Confirm** removes the previously displayed extra bindings and leaves the first two keys alone.

Click either original key to open Deadlock’s binding dialog. Use this route to edit the original pair or to capture mouse buttons 3–5 or a wheel direction in an extra field. Selecting an extra field locks the original keys and Reset until you close the dialog.

Deadlock can give a native binding priority over a console binding without a warning. The editor checks visible keys and can miss conflicts. Assigning a key replaces its previous console command.

## Change or remove a key

Open Jump, select an extra field and press a replacement key, or click its trash icon. **Confirm** removes the old console command. If one extra remains, it moves into field 3. Disabling the VPK leaves saved console bindings in place.

A key without a label may still work after restarting. Avoid replacing a key whose console command has changed since the label appeared.

## Test without saving

With two or three keys shown, click **+** and check that the next field turns green. Press a free key and click **Cancel**. Reopen Jump and check that the original keys are unchanged. With four keys shown, open an existing key and check that all four labels agree with the row.

## Verify that the editor works

Replace the previous VPK and launch Deadlock with only one copy of the mod enabled. Check that the main menu loads before opening Settings. After a restart, [previously assigned keys](history.md) may still work even when slots 3 and 4 look empty. You can check them without changing any bindings.

For a save test, use a free key in a private match. Confirm one extra key, verify Jump on each assigned key, then reopen Settings and check the labels. Removing just the new key should leave the other bindings intact.
