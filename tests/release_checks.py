import json
from pathlib import Path
import sys
import tempfile
import unittest
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from release import check_catalog, commit, stage_release
from release_packages import read_archive


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.downloads = self.root / "downloads"
        self.zip = self.root / "xfit-1.0.0-chrome-unpacked.zip"

    def test_immutable_history_and_integrity(self):
        self.zip.write_bytes(b"first")
        first = stage_release(self.downloads, self.root, "1.0.0")
        self.assertFalse(first["firefox"]["available"])
        self.assertIsNone(first["firefox"]["path"])
        self.assertEqual(stage_release(self.downloads, self.root, "1.0.0"), first)
        self.zip.write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "already exists"):
            stage_release(self.downloads, self.root, "1.0.0")
        self.zip.rename(self.root / "xfit-1.1.0-chrome-unpacked.zip")
        second = stage_release(self.downloads, self.root, "1.1.0")
        self.assertEqual(check_catalog(self.downloads), [second, first])
        catalog = self.downloads / "releases.json"
        data = json.loads(catalog.read_bytes())
        data["releases"][0]["chromium"]["sizeBytes"] += 1
        catalog.write_text(json.dumps(data))
        with self.assertRaisesRegex(ValueError, "Metadata mismatch"):
            check_catalog(self.downloads)

    def test_damaged_archive(self):
        with ZipFile(self.zip, "w") as z:
            z.writestr("manifest.json", "{}")
        self.zip.write_bytes(self.zip.read_bytes()[:-5])
        with self.assertRaisesRegex(ValueError, "Truncated ZIP"):
            read_archive(self.zip, "1.0.0", "chromium")

    def test_partial_commit_rolls_back_both_directories(self):
        staged = self.root / "next"
        dist = self.root / "dist"
        for folder in (self.downloads, dist, staged):
            folder.mkdir()
            (folder / "sentinel").write_text(folder.name)
        with self.assertRaises(FileNotFoundError):
            commit([(staged, self.downloads), (self.root / "missing", dist)])
        for folder in (self.downloads, dist, staged):
            self.assertEqual((folder / "sentinel").read_text(), folder.name)


if __name__ == "__main__":
    unittest.main()
