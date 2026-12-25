"""Run from godot/ after godot --headless --export-release Web build/index.html."""
from pathlib import Path
import json
import os
import re
import unittest

class Export(unittest.TestCase):
    def setUp(self):
        self.base = Path(os.getenv("GODOT_WEB_DIR", "build"))
        self.html = (self.base / "index.html").read_text()
        self.cfg = json.loads(re.search(r"const GODOT_CONFIG = (.*);", self.html)[1])

    def test_single_thread(self):
        self.assertIn("const GODOT_THREADS_ENABLED = false;", self.html)
        self.assertFalse(self.cfg.get("serviceWorker"))
        self.assertFalse(self.cfg["ensureCrossOriginIsolationHeaders"])
        self.assertFalse(self.cfg["gdextensionLibs"])

    def test_relative_package(self):
        self.assertEqual(self.cfg["executable"], "index")
        self.assertIn('src="index.js"', self.html)
        self.assertNotIn("<base ", self.html)
        for name in ("index.pck", "index.wasm"):
            self.assertGreater(self.cfg["fileSizes"][name], 0)
            self.assertEqual((self.base / name).stat().st_size, self.cfg["fileSizes"][name])

    def test_canvas(self):
        self.assertTrue(self.cfg["focusCanvas"])
        self.assertEqual(self.cfg["canvasResizePolicy"], 2)
        self.assertIn('id="canvas"', self.html)

if __name__ == "__main__":
    unittest.main()
