# Update and reinstall

> **This page is for the old browser app (0.1.x) only.** The main game is now **Veyrmarch Godot** (0.2.x). It is a separate
> app with its own saves, and has its own install, rollback and known-issues pages beside it in Ready to Install: follow
> those, not this page. Installing it does not update or remove the browser app. Keep both.

## Game updates: nothing to do

The package opens the live game, so a new web release arrives the next time the game starts.

## Package updates

Only needed when the Xbox shell or controller bridge changes. For the first install, use "0 - Start here".

1. Back up first (below), and note what is saved: a Single Player world and something in it, your online character.
2. Get the new files. Once the new package has passed its checks, the old one moves in Drive to **Previous Versions**.
3. In Device Portal, **Add** the new `.msix` and every `Microsoft.` file, over the installed copy.
   **Do not uninstall first.**
4. Start it. Check Single Player and online saves separately, and report each as kept or lost.

### The signing certificate

The 0.1.6.0 signing certificate expires on **25 Dec 2029 12:40 UTC**. After that do not try to install it, and do not
change the console's clock to get round it. Reinstalling should be refused too, so
do not uninstall a copy you want to keep.

Each build is signed with a new certificate under the same publisher name, `CN=Veyrmarch`. 0.1.6.0's thumbprint is
`EE:61:9C:50:BF:14:26:12:CF:1F:88:D6:87:4D:3C:BD:E9:EF:C6:50`. The build notes expect an update to install over it
and keep saves; a planning review warns it may fail. **Neither has been tried on a console.** If an update is refused,
photograph the code, stop and keep the old version: uninstalling to get past the error deletes its saves.

Installing the same version number again with different contents is also refused. Use a higher version.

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
3. Install again ("0 - Start here", steps 3 and 4, with that package's file names). Check it is still set as a game.
4. Press **Play** once, then **Settings**, **Player key**, paste your key, **Use this key**.
