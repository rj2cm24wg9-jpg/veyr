# Update and reinstall

## Game updates: nothing to do

The package opens the live game, so a new web release arrives the next time the game starts.

## Package updates

Only needed when the Xbox shell or controller bridge changes.

1. Back up first (below).
2. Get the new files and move the old ones in Drive to **Previous Versions**.
3. In Device Portal, **Add** the new `.msix` and every `Microsoft.` file, over the installed copy.
   **Do not uninstall first.**
4. Start it and check that your character is there.

Each build is currently signed with a new certificate under the same publisher name. The build notes expect an
update to install and keep saves; a planning review warns it may fail. **Neither has been tried on a console.** If the update is refused, stop and keep the
old version: uninstalling to get past the error deletes its saves.

Going back to an older version is likely to be refused without uninstalling, so treat it as losing local saves.

## Back up before uninstalling

**Uninstalling deletes this app's saves.**

- **Characters made under Play (online):** **Menu**, **Settings**, **Player key**. Choose **Show code to scan** or
  **Copy key** and keep it somewhere private. Anyone with it can play your characters. It brings back online
  characters and nothing else.
- **Single Player characters and worlds** are only on this Xbox. **Save to file** is untested inside the package.
  Assume uninstalling loses them.

The package and Edge on the same Xbox keep separate saves. The player key joins online characters only.

## Reinstall

1. Back up as above.
2. Device Portal, **My games & apps**, uninstall Veyrmarch.
3. Install again (iPhone install guide, steps 2 to 4). Check it is still set to run as a game.
4. Press **Play** once, then **Settings**, **Player key**, paste your key, **Use this key**.
