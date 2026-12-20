# Did the extra Jump keys survive a restart?

**Leave bindings untouched.** Before opening Settings, check Space in the Hideout. If it jumps, try O and U separately. If both jump, stop. Missing labels are a separate issue.

## Optional read-only check

1. In File Explorer, check the active account’s Steam userdata and Deadlock configuration folders. [Locations vary](binding-research.md#where-the-assignments-are-stored).
   - Local `user_keys_0_slot0.vcfg`
   - Local cloud comparison file `user_keys_0_slot0.vcfg_lastclouded`
   - Steam remote `user_keys.vcfg`
2. Check **Properties → Size** in bytes. In Notepad, look under `bindings` for exact `+in_mantle` matches on I, L, O and U (scancodes 12, 15, 18 and 24). Close without saving.
3. Report only stage, filename, bytes and matching letters. Mark missing files unknown. Keep paths, account IDs and full files private.

For J51, compare F7’s `SAVE`, `CLOSED` and the next launch’s `HIDEOUT`. **Missing blocks are inconclusive.** Compare files before quitting, after exit and Steam sync, then after relaunch. [Steam Cloud](https://partner.steamgames.com/doc/features/cloud) can synchronize around these boundaries. A successful write alone cannot identify which copy loaded. Growth from 95 to 135 bytes alone cannot identify the saved keys.

## Likely explanations in order if Jump fails

1. **Later write or profile rollback.** Check when O and U disappear while I and L remain. Compare the first startup load and save sizes. [Startup alone can write the file](vanilla-hideout.md#what-still-needs-attention).
2. **Action conflict.** If F7 still lists O and U, try I and L in the same Hideout and check for a [native override](history.md#eight-observations).
3. **Partial load.** If all four remain on disk but F7 sees only I and L, check startup load messages and use direct per-key lookups before assuming a limit. I and L were the first two console keys. With those still present, O and U would be the third and fourth console keys in addition to the native pair.
4. **Missing write.** If no copy contains O and U after closing Settings, check which player slot the save log names.
