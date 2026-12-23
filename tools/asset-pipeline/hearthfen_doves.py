"""Models the market's doves: a body with its head and tail, and one wing (the other is its mirror), moved by the game.

  blender --background --python tools/asset-pipeline/hearthfen_doves.py -- web/src/game/world/hearthfen-doves-meshes.ts

Original work, made here from a handful of points; no outside source. Colour and soft shading are baked per corner. Game
space is x, up, front (+z), metres, feet on 0. The wing's root is at the origin, its tip along +x.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hearthfen_kit import Piece, write

ASH, NECK, HEAD, TIP = (0xa9, 0xa2, 0x98), (0x96, 0x82, 0x80), (0x98, 0x92, 0x8c), (0x6c, 0x64, 0x5e)
b = Piece(53)
ring = [(0, 0.165, 0.02), (0.062, 0.105, 0.03), (0, 0.035, 0.03), (-0.062, 0.105, 0.03)]
b.add(ring + [(0, 0.125, -0.15)], [(4, 0, 1), (4, 1, 2), (4, 2, 3), (4, 3, 0)], ASH)
b.add(ring + [(0, 0.185, 0.105)], [(4, 1, 0), (4, 2, 1), (4, 3, 2), (4, 0, 3)], NECK)
h = [(0, 0.24, 0.08), (0.036, 0.165, 0.085), (-0.036, 0.165, 0.085), (0, 0.19, 0.165), (0, 0.17, 0.03)]
b.add(h, [(3, 1, 0), (3, 2, 1), (3, 0, 2), (4, 0, 1), (4, 2, 0)], HEAD)
b.add([(0, 0.13, -0.1), (0.045, 0.115, -0.26), (-0.045, 0.115, -0.26)], [(0, 1, 2)], TIP)
w = Piece(59)
w.sheet([(0, 0, 0.085), (0.12, 0, 0.075), (0.215, 0, -0.06), (0, 0, -0.105)], [(0, 1, 2, 3)], ASH)
write(sys.argv[sys.argv.index("--") + 1], "hearthfen_doves.py", (("DOVE", b, "a market dove without its wings"), ("WING", w, "its right wing, both sides")))
