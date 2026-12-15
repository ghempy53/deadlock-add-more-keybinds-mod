# Jump with four keys

Open **Settings → Keybinds → Movement** and hover over **Jump / mantle**. The first two keys use Deadlock’s regular settings. The extra keys use console bindings shared across heroes. The VPK checks for existing Jump bindings automatically. This feature still needs a Windows test.

| Keys shown | What to expect |
| --- | --- |
| One | Deadlock’s original **+** adds a second key. |
| Two | **+** opens **Bind Hotkey** with field 3 selected. |
| Three | **+** opens **Bind Hotkey** with field 4 selected. |
| Four | The row displays all four keys and hides **+**. Click a key to open the dialog. |

## Set extra keys

1. Click **+** and wait for the green outline in **Bind Hotkey**.
2. Press a free key. Its label should appear in the selected field.
3. Choose **Confirm** to apply the change or **Cancel** to discard it.

The **+** opens a four-field editor with the first two keys locked. It accepts letters, digits and Space. Support for mouse buttons 3–5 in this editor is experimental.

Click either original key to open Deadlock’s binding dialog. Use this route to edit the original pair or to capture a mouse wheel direction in an extra field. Selecting an extra field locks the original keys and Reset until you close the dialog.

Deadlock can give a native binding priority over a console binding without a warning. The editor checks visible keys and can miss conflicts. Assigning a key replaces its previous console command.

## Change or remove a key

Open Jump, select an extra field and press a replacement key, or click its trash icon. **Confirm** removes the old console command. If one extra remains, it moves into field 3. Disabling the VPK leaves saved console bindings in place.

If Settings cannot read the bindings, the mod keeps the labels it knows for this session. A key without a label may still work after restarting. Avoid replacing a key whose console command has changed since the label appeared.

## Test without saving

With two or three keys shown, click **+** and check that the next field turns green. Press a free key and click **Cancel**. Reopen Jump and check that the original keys are unchanged. With four keys shown, open an existing key and check that all four labels agree with the row.

## Verify that the editor works

The [Windows test](history.md) left Space and J assigned through Settings and I and L assigned through the console. On that setup, the first check after a restart is whether all four appear automatically in the row and dialog. No import or key changes are needed for that check.

For a save test, use a free key in a private match. Confirm one extra key, verify Jump on each assigned key, then reopen Settings and check the labels. Removing just the new key should leave the other bindings intact.
