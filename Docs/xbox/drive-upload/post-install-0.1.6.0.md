# After the install: verify, record, and if needed back out (0.1.6.0)

For use once the Series X install has been tried. It does not ask for a new install. Nothing here has been run on a
console. Written by hand: it is **not** one of the five Drive replacements, so do not upload it with them.

Write the answers in a copy of `../install-result-template.md`, under `../results/`. Never write them into the version
record. **Never capture the player key, the Device Portal password or your network address.**

## 1. Which version is installed

- [ ] Device Portal, **My games & apps** (or Dev Home, Veyrmarch, **View details**) shows **0.1.6.0**. Screenshot it
- [ ] Only one Veyrmarch is listed
- [ ] App type says **Game**

The game itself is not expected to show the package version. If another version is listed, stop and send the screenshot.

## 2. Launch, controller, saves

| Check | Pass when | Capture |
| --- | --- | --- |
| Launch | Title screen, then a world you can walk in | Photo of each |
| Drawing | The report box says GPU | Photo after a minute in Hearthfen |
| Report file | `renderer.json` copied after the box has shown in the world for ten seconds | The file |
| Controller | Move, look, A, B, X, Y, LB, RB, LT, RT, D-pad, View and Menu each do something; B never closes the game | Name any that fail |
| Controller off and on | The game pauses and then responds again | Note |
| Picture and sound | Reaches every edge; effects and music are heard | Photo if cut off |
| Save, Single Player | Gather something, wait 10 s, quit fully, reopen: still there | Photo before and after |
| Save, online | The same with an online character | Photo before and after |
| Console restart | Both saves still there | Note |

A check that was not done is **unknown**, not a pass.

## 3. Rolling back

**There is no earlier package to go back to.** 0.1.6.0 is the first one put in Drive for this console. So:

1. If it installed but misbehaves: quit it and **leave it installed**. That keeps its saves. Send the captures above.
2. To keep playing meanwhile: open <https://veyrmarch.vercel.app> in **Edge on the Xbox** and choose Xbox. Online characters
   come across with the player key; Single Player characters in the package do not.
3. If the install failed: nothing to undo. Follow the failure table in "5 - Troubleshooting".
4. Uninstalling is **not** a repair step: it deletes the package's saves. Only if the owner decides to remove it anyway,
   first copy the player key (**Menu**, **Settings**, **Player key**) somewhere private, accept that Single Player saves
   will be lost, then use Device Portal, **My games & apps**, uninstall.

Do not leave Developer Mode, reset the app, add a certificate or change security settings to get past a problem.

For a later package: keep the version that works until the new one has passed section 2. Going back to a lower version is
likely to be refused without uninstalling, so treat it as losing local saves.

## 4. What this package is, for comparison

Run 51785871867, artifact zip SHA-256 `1ba1f0f6ab1eea4febfe4bb42e09614fd7451c1bf1dd5462eff723ebd8f2763c`.
Certificate SHA-1 thumbprint `EE:61:9C:50:BF:14:26:12:CF:1F:88:D6:87:4D:3C:BD:E9:EF:C6:50`.

| File | Bytes | SHA-256 |
| --- | --- | --- |
| INSTALL.txt | 4168 | 49e7dbe9725913148adb150ecb611350a860b8f2f0f6fc352a1846f26d5bff98 |
| Microsoft.NET.Native.Framework.2.2.appx | 5204216 | c195047f4af9c3ff3d92c40e55a901cf7cfa08a679b8ca2543bb104bab2f7ff1 |
| Microsoft.NET.Native.Runtime.2.2.appx | 244530 | 27fae660d8c609e020703bb463b6601e62811dc75db19975bcb7d68d959b527d |
| Microsoft.UI.Xaml.2.8.appx | 4932225 | 1421dba0b7f1da87e6ad52e17c25d38bcd2159bd7f91c85034cfa837238abaaa |
| Microsoft.VCLibs.x64.14.00.Desktop.appx | 6757465 | 077a3d1a5d0622bd3004dca85f5e192d6e98ec79b83d4aa06766759ea6c09c3d |
| Microsoft.VCLibs.x64.14.00.appx | 896581 | 9c17b521f9d690a1f504da5108ed6eec5669eb3a8fd1331eef43e40d84e74283 |
| Veyrmarch_0.1.6.0_x64.cer | 778 | b85d4941bcb3d3fea474eccd99c633b6c7f8abb84266c3b629360c62a8686eb3 |
| Veyrmarch_0.1.6.0_x64.msix | 1421165 | 6d99053c5710028a2db927883a852c5e08432ffd653f34e60517f2b5ccaaedd8 |

To check the Drive folder against these, run the release audit (`../release-audit.md`); nothing needs hashing by hand.
