from __future__ import annotations

import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


SCRIPT = Path(__file__).with_name("delivery_guard.py")


class DeliveryGuardTests(unittest.TestCase):
    def run_guard(self, *arguments: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            [sys.executable, str(SCRIPT), *arguments],
            text=True,
            capture_output=True,
            check=False,
        )

    def prepare_docx(self, root: Path) -> tuple[Path, Path, Path]:
        source = root / "paper.docx"
        source.write_bytes(b"authoritative source")
        result = self.run_guard("prepare", "--source", str(source), "--format", "docx")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        delivery = Path(re.search(r"^delivery_dir=(.+)$", result.stdout, re.MULTILINE).group(1))
        manifest = Path(re.search(r"^manifest=(.+)$", result.stdout, re.MULTILINE).group(1))
        working = Path(re.search(r"^working_source=(.+)$", result.stdout, re.MULTILINE).group(1))
        self.assertTrue(working.is_file())
        return source, delivery, manifest

    def write_docx_outputs(self, delivery: Path) -> None:
        for name in (
            "paper-polished-clean.docx",
            "paper-polished-comparison.docx",
            "terminology-ledger.md",
            "author-checklist.md",
        ):
            (delivery / name).write_text("artifact\n", encoding="utf-8")
        (delivery / "polishing-status.md").write_text(
            "Source SHA-256: recorded\nGenerated files: "
            "paper-polished-clean.docx, paper-polished-comparison.docx, "
            "terminology-ledger.md, author-checklist.md, polishing-status.md\n",
            encoding="utf-8",
        )

    def test_prepare_uses_new_version_and_verify_passes(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source, delivery, manifest = self.prepare_docx(root)
            self.write_docx_outputs(delivery)
            result = self.run_guard("verify", "--manifest", str(manifest))
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertEqual(source.read_bytes(), b"authoritative source")

            second = self.run_guard("prepare", "--source", str(source), "--format", "docx")
            self.assertEqual(second.returncode, 0, second.stdout + second.stderr)
            second_delivery = Path(re.search(r"^delivery_dir=(.+)$", second.stdout, re.MULTILINE).group(1))
            self.assertEqual(second_delivery.name, "paper-repolish-article-v02")

    def test_verify_fails_when_deliverable_is_missing(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            _, delivery, manifest = self.prepare_docx(Path(directory))
            self.write_docx_outputs(delivery)
            (delivery / "paper-polished-comparison.docx").unlink()
            result = self.run_guard("verify", "--manifest", str(manifest))
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("missing or empty deliverables", result.stdout)

    def test_verify_fails_when_authoritative_source_changes(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            source, delivery, manifest = self.prepare_docx(Path(directory))
            self.write_docx_outputs(delivery)
            source.write_bytes(b"modified authoritative source")
            result = self.run_guard("verify", "--manifest", str(manifest))
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("authoritative source changed", result.stdout)

    def test_latex_single_route_requires_both_tex_and_pdf_outputs(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "main.tex"
            source.write_text("\\begin{document}source\\end{document}\n", encoding="utf-8")
            result = self.run_guard("prepare", "--source", str(source), "--format", "latex-single")
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            delivery = Path(re.search(r"^delivery_dir=(.+)$", result.stdout, re.MULTILINE).group(1))
            manifest = Path(re.search(r"^manifest=(.+)$", result.stdout, re.MULTILINE).group(1))
            names = (
                "main-polished-clean.tex",
                "main-polished-clean.pdf",
                "main-polished-comparison.tex",
                "main-polished-comparison.pdf",
                "terminology-ledger.md",
                "author-checklist.md",
                "polishing-status.md",
            )
            for name in names:
                (delivery / name).write_text(name, encoding="utf-8")
            (delivery / "polishing-status.md").write_text(
                "SHA-256 recorded\nGenerated files: " + ", ".join(names), encoding="utf-8"
            )
            result = self.run_guard("verify", "--manifest", str(manifest))
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_latex_project_copies_dependencies_and_rejects_outside_delivery(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            project = root / "article"
            project.mkdir()
            source = project / "main.tex"
            source.write_text("\\input{chapter}\n", encoding="utf-8")
            (project / "chapter.tex").write_text("body\n", encoding="utf-8")
            result = self.run_guard(
                "prepare",
                "--source",
                str(source),
                "--project-root",
                str(project),
                "--format",
                "latex-project",
            )
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            delivery = Path(re.search(r"^delivery_dir=(.+)$", result.stdout, re.MULTILINE).group(1))
            self.assertEqual(delivery.parent, project.resolve())
            self.assertTrue((delivery / ".repolish-work" / "article" / "chapter.tex").is_file())

            nested_result = self.run_guard(
                "prepare",
                "--source",
                str(source),
                "--project-root",
                str(project),
                "--output-parent",
                str(root),
                "--format",
                "latex-project",
            )
            self.assertNotEqual(nested_result.returncode, 0)
            self.assertIn("inside the authoritative project root", nested_result.stdout)

            (project / "new-dependency.tex").write_text("new\n", encoding="utf-8")
            manifest = Path(re.search(r"^manifest=(.+)$", result.stdout, re.MULTILINE).group(1))
            inventory_result = self.run_guard("verify", "--manifest", str(manifest))
            self.assertNotEqual(inventory_result.returncode, 0)
            self.assertIn("file inventory changed", inventory_result.stdout)


if __name__ == "__main__":
    unittest.main()
