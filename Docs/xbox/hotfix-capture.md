# Hotfix diagnostic capture (0.1.6.0, Series X)

> **Old browser app (`Veyrmarch.Shell`, 0.1.x) only.** Godot is the primary game, Xbox first; the web game is the backup.
> The Godot package (`Veyrmarch.Game`, 0.2.x) is a different app: see `godot-package.md`.

About ten minutes. Nothing is installed or removed. Do not uninstall Veyrmarch. Write `unknown` for anything you cannot
get; a photo is better than memory.

The game changed on 25 December without a new package (`safe-startup-release.md`). Quit Veyrmarch fully and start it
before this, and write the date and time: a reading from before then is of the old game.

Date and time: ________

## 1. App type

**Dev Home**, highlight Veyrmarch, **View**, **View details**. Answer: **Game / App** = ________
If it says App, change it to Game, quit Veyrmarch, and say so. Also answer: did a screen say it was running as an app? ____

## 2. The box (in Veyrmarch)

It shows by itself on a version's first launch. Otherwise hold **both sticks in** for 1.5 seconds; a busy page may
answer late. Wait ten seconds, then photograph it.

- First line: **GPU / SOFTWARE / NO WEBGL2 / UNKNOWN / no box** = ________
- Frames a second ______ slowest 1% ______ worst frame ______ ms
- Memory: ______ of ______ MB

## 3. Timings (in Veyrmarch, use a phone stopwatch; stop waiting after 3 minutes)

| Step | Seconds, or "never" |
| --- | --- |
| Start to the main menu appearing | |
| Controller press to the menu answering | |
| Choosing a world to being able to walk | |

What is on screen when it stops (photo): ________

## 4. `renderer.json`, if you can

With the box showing: Device Portal, **File explorer**, **LocalAppData**, `Veyrmarch.Shell_…`, **LocalState**, download
`renderer.json`. It is only written while the box is up, so check that its `at` time is from this test.

## 5. The same site in Edge on the Xbox

Open <https://veyrmarch.vercel.app> in **Edge**. If it asks how you are playing, choose Xbox and Series X. Use
**Single Player**; enter no player key. Browser play does not touch the app's saves.

| Step | Seconds, or "never" |
| --- | --- |
| Page to the main menu appearing | |
| Controller press to the menu answering | |
| Choosing a world to being able to walk | |

Better, worse or the same as the app: ________
