# The old Unity project

Kept, not developed. Written in October 2026 and **never opened in Unity**. The game is made in Godot now: `../../native-godot/`.
The rules library, the offline authority and the client logic build and pass their 134 tests on .NET 8; `.github/workflows/legacy-unity.yml`
runs them when something here changes. Paths below are from this folder. Architecture: `ARCHITECTURE.md`. What was checked and what was
not: `../docs/PROJECT_AUDIT.md`, `../docs/KNOWN_ISSUES.md`. The device script for a first phone build: `../../Docs/device/PHASE3.md`.

## Open it in Unity

1. Unity Hub → Add project from disk → this folder. Use Unity **6000.3.x**.
2. Menu **Veyrmarch → Setup → Run All Setup Steps**, then restart the editor once.
3. Menu **Veyrmarch → Validate Project** should report `clean`.
4. Open `Assets/_Project/Scenes/Boot.unity` and press Play: WASD, Shift sprint, Space jump, K dodge, right-mouse look. On a phone, use the on-screen controls.

## Run the tests without Unity

Needs the .NET 8 SDK.

```bash
dotnet test sim/Veyrmarch.sln     # sim, server host, client core: 134 tests
dotnet build sim/Veyrmarch.sln    # also type-checks the Unity code (see below)
dotnet run --project sim/Veyr.Check   # content audit
dotnet run --project sim/Veyr.Loop    # gather, craft, wolf loop in the sim
```

The libraries Unity shares with the tests build as `netstandard2.1` with C# 9, Unity 6's limits. The Unity-side assemblies build against hand-written declarations of the Unity API (`tools/unity-api-stubs`), with each assembly's references copied from its asmdef. That catches type errors and forbidden references, such as the client reaching into the server. It is not a Unity compile.

## Layout

| Path | What |
| --- | --- |
| `Packages/com.veyrmarch.content` | Item, recipe, actor, boss, region definitions (pure C#) |
| `Packages/com.veyrmarch.sim` | Authoritative rules and the 20 Hz world step (pure C#) |
| `Packages/com.veyrmarch.net` | Intent and snapshot contract |
| `Packages/com.veyrmarch.server` | Embedded offline authority |
| `Packages/com.veyrmarch.clientcore` | Engine-free client logic: touch, camera, prediction, frame stats, quality tiers |
| `Assets/_Project/Code` | Unity: `Client` (views and adapters), `App` (composition root), `Editor` (setup and scene generator) |
| `Assets/Tests/PlayMode` | Play-mode smoke tests |
| `sim/` | .NET solution: tests and compile checks |
