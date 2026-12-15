# Jump with four keys

The two original slots work as usual. The **Jump · Extra keys** row below them adds two console bindings shared across heroes. The prototype supports letters, numbers, Space, mouse buttons 3–5 and both scroll directions.

## Already using L and I for Jump?

1. Select **3**, choose **L**, and click **Already bound**.
2. Select **4**, choose **I**, and click **Already bound**.

This labels your existing keys without changing them. Use the same steps for any other confirmed Jump keys. The labels last for the current UI session. After a restart, a plus sign means the editor has no label for that slot. The key may still work. The editor cannot read saved console bindings automatically.

## Set a new key

1. Find a free key in the game's Keybind Map. Also use the F7 console to check its engine binding. For example, `bind l` checks L. Pick a different key if you see an existing command.
2. In **Settings → Keybinds → Movement**, click **3** or **4** under Jump. Type a letter or number, or click a key.
3. Review the command. Choose **Bind key**, then **Confirm bind**. This replaces any console binding on that key.
4. Close Settings. In a private match, test the key and check the result with `bind l` for L, substituting the key you chose. A successful Jump binding reads `+in_mantle`.

**Sent** means the editor requested the change. Deadlock does not send the editor a success response. If the query is still empty, reopen the slot, select **Copy command** and paste the command into F7. You can also type the preview manually.

The editor checks the other extra slot and native key labels it can read. It can miss hidden settings, icons, keyboard layouts and other heroes. A native binding can override the console binding without erasing it. Removing the native binding can bring the extra Jump key back.

## Change or remove a key

- **Forget label** removes only the displayed label.
- **Clear key → Confirm clear** removes the console binding for that key. Check first that the binding still belongs to Jump. To change keys, clear the old one, then bind the replacement.
- To restore a missing label before clearing, select the key and press **Already bound**.
- To remove the mod, clear the extra keys you no longer want, close Deadlock, then disable the VPK. Removing the VPK by itself leaves saved console bindings in place. If the editor is gone, check the key first with `bind l` and run `unbind l` only if L is still the Jump key you want to remove.

## Verify that the editor works

The original four-key test left **L** and **I** assigned. Simply jumping with them again cannot prove the editor did anything. For a reversible check, verify L is still `+in_mantle`, label it, clear it in the editor and check that `bind l` is empty. Bind L again from the editor and check that the command returns. If necessary, restore it manually with `bind "l" "+in_mantle"`.
