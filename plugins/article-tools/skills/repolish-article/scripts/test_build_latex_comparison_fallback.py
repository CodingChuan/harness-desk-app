from __future__ import annotations

import hashlib
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


SCRIPT = Path(__file__).with_name("build_latex_comparison_fallback.py")


SOURCE_TEMPLATE = r"""\documentclass{article}
\begin{document}
\begin{abstract}
Abstract source text with \textbf{nested} wording.
\end{abstract}

\begin{keyword}
source-keyword, second-keyword
\end{keyword}

\section{Source section heading}

Body source paragraph with a \emph{technical} distinction.

\subsection{Source subsection heading}

Subsection source paragraph.

\begin{figure}
\caption{Source caption with \textbf{nested} markup.}
\end{figure}

\begin{table}
\caption{Source table caption.}
\begin{tablenotes}
\item\tnote{Source table note.}
\end{tablenotes}
\end{table}

\section*{Acknowledgements}

Source acknowledgement paragraph.

\section*{Data availability}

Source availability paragraph.

\section*{Declaration of competing interest}

Source declaration paragraph.
\end{document}
"""


CLEAN_TEMPLATE = SOURCE_TEMPLATE.replace(
    "Abstract source text with \\textbf{nested} wording.",
    "Abstract polished text with \\textbf{nested} wording.",
).replace("source-keyword, second-keyword", "polished-keyword, second-keyword")
CLEAN_TEMPLATE = CLEAN_TEMPLATE.replace("Source section heading", "Polished section heading")
CLEAN_TEMPLATE = CLEAN_TEMPLATE.replace("Source subsection heading", "Polished subsection heading")
CLEAN_TEMPLATE = CLEAN_TEMPLATE.replace("Body source paragraph", "Body polished paragraph")
CLEAN_TEMPLATE = CLEAN_TEMPLATE.replace("Subsection source paragraph", "Subsection polished paragraph")
CLEAN_TEMPLATE = CLEAN_TEMPLATE.replace("Source caption with", "Polished caption with")
CLEAN_TEMPLATE = CLEAN_TEMPLATE.replace("Source table caption", "Polished table caption")
CLEAN_TEMPLATE = CLEAN_TEMPLATE.replace("Source table note", "Polished table note")
CLEAN_TEMPLATE = CLEAN_TEMPLATE.replace("Source acknowledgement paragraph", "Polished acknowledgement paragraph")
CLEAN_TEMPLATE = CLEAN_TEMPLATE.replace("Source availability paragraph", "Polished availability paragraph")
CLEAN_TEMPLATE = CLEAN_TEMPLATE.replace("Source declaration paragraph", "Polished declaration paragraph")


class ComparisonFallbackTests(unittest.TestCase):
    def run_cli(self, source: str, clean: str, document_kind: str = "main") -> tuple[subprocess.CompletedProcess[str], Path, Path, Path, tempfile.TemporaryDirectory[str]]:
        temporary = tempfile.TemporaryDirectory()
        root = Path(temporary.name)
        source_path = root / "source.tex"
        clean_path = root / "clean.tex"
        comparison_path = root / "comparison.tex"
        report_path = root / "coverage.json"
        source_path.write_text(source, encoding="utf-8")
        clean_path.write_text(clean, encoding="utf-8")
        result = subprocess.run(
            [
                sys.executable,
                str(SCRIPT),
                "--source",
                str(source_path),
                "--clean",
                str(clean_path),
                "--comparison",
                str(comparison_path),
                "--report",
                str(report_path),
                "--document-kind",
                document_kind,
            ],
            check=False,
            capture_output=True,
            text=True,
        )
        return result, comparison_path, report_path, clean_path, temporary

    def test_synthetic_categories_reconcile(self) -> None:
        result, comparison, report_path, _, temporary = self.run_cli(SOURCE_TEMPLATE, CLEAN_TEMPLATE)
        try:
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(result.stderr, "")
            report = json.loads(report_path.read_text(encoding="utf-8"))
            expected = {
                "abstract": (1, 1),
                "keywords": (1, 1),
                "section_heading": (4, 1),
                "subsection_heading": (1, 1),
                "body_prose": (2, 2),
                "caption_or_table_note": (3, 3),
                "acknowledgement": (1, 1),
                "availability": (1, 1),
                "declaration": (1, 1),
            }
            for category, (count, changed) in expected.items():
                self.assertEqual(report["categories"][category]["source_count"], count, category)
                self.assertEqual(report["categories"][category]["clean_count"], count, category)
                self.assertEqual(report["categories"][category]["changed_count"], changed, category)
                self.assertEqual(report["categories"][category]["emitted_pair_count"], changed, category)
            self.assertEqual(report["total_changed_count"], report["total_emitted_pair_count"])
            appendix = comparison.read_text(encoding="utf-8").split("\\clearpage", 1)[1]
            self.assertNotIn("\\caption", appendix)
            self.assertIn("Comparison abstract 1", appendix)
            self.assertIn("Comparison keywords 1", appendix)
            self.assertIn("Comparison section heading 1", appendix)
        finally:
            temporary.cleanup()

    def test_mismatched_category_fails_closed(self) -> None:
        clean = CLEAN_TEMPLATE.replace("\\begin{keyword}\npolished-keyword, second-keyword\n\\end{keyword}\n\n", "")
        result, comparison, report_path, _, temporary = self.run_cli(SOURCE_TEMPLATE, clean)
        try:
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("comparison_error=", result.stdout)
            self.assertEqual(result.stderr, "")
            self.assertFalse(comparison.exists())
            self.assertFalse(report_path.exists())
        finally:
            temporary.cleanup()

    def test_unbalanced_caption_fails_closed(self) -> None:
        clean = CLEAN_TEMPLATE.replace("\\caption{Polished caption with \\textbf{nested} markup.}", "\\caption{Polished caption with \\textbf{nested} markup.")
        result, comparison, report_path, _, temporary = self.run_cli(SOURCE_TEMPLATE, clean)
        try:
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("comparison_error=", result.stdout)
            self.assertEqual(result.stderr, "")
            self.assertFalse(comparison.exists())
            self.assertFalse(report_path.exists())
        finally:
            temporary.cleanup()

    def test_identical_input_is_deterministic(self) -> None:
        result1, comparison1, report1, clean_path, temporary1 = self.run_cli(SOURCE_TEMPLATE, SOURCE_TEMPLATE)
        result2, comparison2, report2, _, temporary2 = self.run_cli(SOURCE_TEMPLATE, SOURCE_TEMPLATE)
        try:
            self.assertEqual(result1.returncode, 0, result1.stderr)
            self.assertEqual(result2.returncode, 0, result2.stderr)
            first_comparison_hash = hashlib.sha256(comparison1.read_bytes()).hexdigest()
            first_report_hash = hashlib.sha256(report1.read_bytes()).hexdigest()
            self.assertEqual(first_comparison_hash, hashlib.sha256(comparison2.read_bytes()).hexdigest())
            self.assertEqual(first_report_hash, hashlib.sha256(report2.read_bytes()).hexdigest())
            report = json.loads(report1.read_text(encoding="utf-8"))
            self.assertEqual(report["total_changed_count"], 0)
            self.assertEqual(report["total_emitted_pair_count"], 0)
            clean_prefix = clean_path.read_text(encoding="utf-8").partition("\\end{document}")[0]
            self.assertTrue(comparison1.read_text(encoding="utf-8").startswith(clean_prefix))
        finally:
            temporary1.cleanup()
            temporary2.cleanup()


if __name__ == "__main__":
    unittest.main()
