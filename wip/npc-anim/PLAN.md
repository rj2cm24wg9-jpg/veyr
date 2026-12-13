# NPC animation gaps — prep (no branch yet)
Stance-foot velocity at clip rate 1 (H/s = body heights per second), measured /home/ubuntu/npc-prep/stance.test.ts
| NPC | asset | plan h | walk clip m/s | game speed | current rate | slide now | correct rate | run clip m/s |
| Brannoc | forger | 1.78 | 1.23 | 1.35 | 1.25 | +14% | 1.10 | 3.84 |
| Harl | mouser | 1.75 | 1.14 | 1.35 | 1.25 | +5% | 1.19 | 3.55 |
| Old Mabry | miner | 1.62 | 0.99 | 0.70 | 0.65 | -8% | 0.71 | 2.67 (p25 noisy) |
| Aldo | lumber | 1.76 | 1.28 | 1.35 | 1.25 | +19% | 1.05 | 4.29 |
| Hob | outrider | 1.80 | 1.49 | 1.35 | 1.25 | +38% | 0.91 | 4.38 |
Rest/bind conventions differ (SmartRigArmature metres: forger/mouser/miner; Armature cm: lumber/outrider; Armature 0.01 + rotated hips: archer); arms T-pose on mouser/miner, angled on forger/lumber/outrider -> direction-matching retarget required.
Idle donors: forger Confused_Scratch (own), outrider Idle_3 (own), archer Idle_11 / Idle_6 (retarget) for Harl, Mabry, Aldo.
Talk: Mixamo (awaiting Adobe login) else Blender-authored on archer skeleton.
Run: npcs.ts hurry rule (leg > 14 m or home-at-night > 10 m), runSpeed ~3.2 m/s, Mabry none. Pose selects by actual m/s.
