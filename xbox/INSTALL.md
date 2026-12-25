# Put Veyrmarch on your Xbox from an iPhone

You need: the Xbox in Developer Mode with an account signed in, and the iPhone on the **same Wi-Fi**. Keep this on your
home network: never forward a port or open Device Portal to the internet.

## 1. Download (iPhone, Safari)

1. Sign in to github.com in Safari. GitHub gives build files only to signed-in people.
2. Open <https://github.com/rj2cm24wg9-jpg/veyr/actions/workflows/xbox.yml?query=event%3Apush+is%3Asuccess> and tap the
   newest run. Take packages from this list only: a run marked *pull request* can be anyone's.
   If the page looks cut off, tap **aA** in the address bar, then **Request Desktop Website**.
3. Under **Artifacts**, tap **Veyrmarch-Xbox-0.1.N.0**. Leave anything named *failed-do-not-install* alone.
4. In the **Files** app, open Downloads and tap the `.zip`. It becomes a folder holding:
   - `Veyrmarch_0.1.N.0_x64.msix`: the game
   - several files starting `Microsoft.`: what it depends on
   - `SHA256SUMS.txt`: fingerprints of the files, for checking a copy
   - a `.cer` file: only for a Windows PC, the Xbox should not ask for it

## 2. Turn on Device Portal (Xbox)

1. In **Dev Home**, open **Remote Access Settings**.
2. Tick **Enable Xbox Device Portal** and set a username and password. Pick new ones; do not send them to anyone.
3. Dev Home shows an address such as `https://192.168.1.50:11443`. Use the one on your screen.

## 3. Install (iPhone, Safari)

1. Type the address, with `https://`. Safari warns that the connection is not private, because the Xbox made its own
   certificate. For this address on your own Wi-Fi: **Show Details**, then **visit this website**. Sign in.
2. On **My games & apps**, tap **Add**.
3. Choose `Veyrmarch_0.1.N.0_x64.msix`, then **Next**.
4. Add **every** file starting `Microsoft.` as a dependency, then **Start**. Wait until it says it is done.

If Safari shows the files greyed out, do this step in a browser on any computer on the same Wi-Fi.

## 4. Make it a Game (Xbox), before the first launch

As an app it gets 1 GB of memory and part of the graphics chip. As a game it gets 5 GB and all of it. Either:

- Device Portal: **Settings**, tick **Treat UWP apps as games by default**; or
- Dev Home: highlight Veyrmarch, press **View**, **View details**, set **App type** to **Game**.

Close Veyrmarch if it is open, then start it. If it says it is running as an app, this step did not take.

## 5. First launch: read the box at the top

| It says | It means |
| --- | --- |
| **GPU** and a name with *Direct3D11* or *AMD* | The graphics chip is drawing. This is what we want |
| **SOFTWARE** | The processor is drawing. Stop and send a photo |
| **UNKNOWN** | The browser hides the name. Send a photo; the frame rate decides |
| **NOT RUNNING AS A GAME** | Go back to step 4 |

**Send a photo of the box twice:** on the title screen, and after a minute walking around Hearthfen. Then **hold both sticks
in for 1.5 seconds** to put it away; the same brings it back. (In play that also taps sprint and switch perspective.)

Then check: picture reaches the edges · sound · every button · B never closes the game · controller off and on again ·
Xbox button and back · quit, start again, and your save is there.

## Updates and saves

- Changes to the game arrive by themselves. Only a new shell needs installing: repeat steps 1 and 3. Saves stay.
- **Uninstalling deletes this app's saves.** The player key (Settings) brings back characters made under **Play**, and
  nothing else: keep a copy of it somewhere safe. **Single Player** worlds are only on this Xbox. The game's
  **Save to file** is untested in this app, so do not count on it here: treat uninstalling as losing those worlds.
- Edge on the Xbox and this app keep separate saves. The player key joins the **Play** characters only.

## If it goes wrong

| Problem | Try |
| --- | --- |
| Device Portal will not open | Same Wi-Fi? `https://` typed? Address still the one in Dev Home? A VPN or iCloud Private Relay can also get in the way |
| Install fails, "dependency" | A `Microsoft.` file was missed: add them all |
| Install fails, `0x80073CFB` or `0x80073D06` | That version or a newer one is already on. Use a newer build; do **not** uninstall |
| Install fails, other | Someone must be signed in on the Xbox. Send a photo of the message |
| "Could not be reached" | The Xbox's internet connection, then press A |
| Closes by itself | Step 4 |
