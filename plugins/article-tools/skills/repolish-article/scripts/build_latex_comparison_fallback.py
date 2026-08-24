from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path


CATEGORY_ORDER = (
    "abstract",
    "keywords",
    "section_heading",
    "subsection_heading",
    "subsubsection_heading",
    "body_prose",
    "supplementary_prose",
    "caption_or_table_note",
    "acknowledgement",
    "availability",
    "declaration",
)

DISPLAY_CATEGORY = {
    "abstract": "abstract",
    "keywords": "keywords",
    "section_heading": "section heading",
    "subsection_heading": "subsection heading",
    "subsubsection_heading": "subsubsection heading",
    "body_prose": "body prose",
    "supplementary_prose": "supplementary prose",
    "caption_or_table_note": "caption or table note",
    "acknowledgement": "acknowledgement",
    "availability": "availability",
    "declaration": "declaration",
}

HEADING_COMMANDS = {
    "section": "section_heading",
    "subsection": "subsection_heading",
    "subsubsection": "subsubsection_heading",
}

ROLE_BY_CATEGORY = {
    "acknowledgement": "acknowledgement",
    "availability": "availability",
    "declaration": "declaration",
}


class ComparisonError(RuntimeError):
    """Raised when comparison input is ambiguous or cannot be reconciled."""


@dataclass(frozen=True)
class Item:
    category: str
    raw: str
    start: int
    end: int

    @property
    def literal(self) -> str:
        return " ".join(self.raw.split())


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest().upper()


def normalize_lines(value: str) -> str:
    return value.replace("\r\n", "\n").replace("\r", "\n")


def scan_balanced(text: str, start: int, opening: str, closing: str) -> int:
    depth = 0
    index = start
    while index < len(text):
        character = text[index]
        if character == "\\":
            index += 2
            continue
        if character == opening:
            depth += 1
        elif character == closing:
            depth -= 1
            if depth == 0:
                return index + 1
        index += 1
    raise ComparisonError(f"unbalanced {opening}{closing} group at offset {start}")


def skip_optional_argument(text: str, start: int) -> int:
    index = start
    while index < len(text) and text[index].isspace():
        index += 1
    if index < len(text) and text[index] == "[":
        index = scan_balanced(text, index, "[", "]")
        while index < len(text) and text[index].isspace():
            index += 1
    return index


def extract_environment(text: str, environment: str) -> list[tuple[int, int, int, int]]:
    pattern = re.compile(rf"\\begin\{{{re.escape(environment)}\}}")
    end_pattern = re.compile(rf"\\end\{{{re.escape(environment)}\}}")
    matches: list[tuple[int, int, int, int]] = []
    cursor = 0
    while True:
        begin = pattern.search(text, cursor)
        if begin is None:
            return matches
        end = end_pattern.search(text, begin.end())
        if end is None:
            raise ComparisonError(f"missing \\end{{{environment}}} after offset {begin.start()}")
        matches.append((begin.start(), begin.end(), end.start(), end.end()))
        cursor = end.end()


def extract_command_items(text: str, command_pattern: str, category: str) -> tuple[list[Item], list[tuple[int, int]]]:
    items: list[Item] = []
    spans: list[tuple[int, int]] = []
    for match in re.finditer(command_pattern, text):
        argument_start = skip_optional_argument(text, match.end())
        if argument_start >= len(text) or text[argument_start] != "{":
            raise ComparisonError(f"missing braced argument for {category} at offset {match.start()}")
        argument_end = scan_balanced(text, argument_start, "{", "}")
        items.append(Item(category, text[argument_start + 1 : argument_end - 1], match.start(), argument_end))
        spans.append((match.start(), argument_end))
    return items, spans


def extract_captionof_items(text: str) -> tuple[list[Item], list[tuple[int, int]]]:
    items: list[Item] = []
    spans: list[tuple[int, int]] = []
    pattern = re.compile(r"\\captionof(?![A-Za-z@])")
    for match in pattern.finditer(text):
        type_start = skip_optional_argument(text, match.end())
        if type_start >= len(text) or text[type_start] != "{":
            raise ComparisonError(f"missing caption type for captionof at offset {match.start()}")
        type_end = scan_balanced(text, type_start, "{", "}")
        argument_start = skip_optional_argument(text, type_end)
        if argument_start >= len(text) or text[argument_start] != "{":
            raise ComparisonError(f"missing caption body for captionof at offset {match.start()}")
        argument_end = scan_balanced(text, argument_start, "{", "}")
        items.append(Item("caption_or_table_note", text[argument_start + 1 : argument_end - 1], match.start(), argument_end))
        spans.append((match.start(), argument_end))
    return items, spans


def extract_heading_items(text: str) -> tuple[list[Item], list[tuple[int, int]], list[tuple[int, str, str]]]:
    items: list[Item] = []
    spans: list[tuple[int, int]] = []
    scopes: list[tuple[int, str, str]] = []
    pattern = re.compile(r"\\(section|subsection|subsubsection)(?:\*)?(?![A-Za-z@])")
    for match in pattern.finditer(text):
        argument_start = skip_optional_argument(text, match.end())
        if argument_start >= len(text) or text[argument_start] != "{":
            raise ComparisonError(f"missing heading argument at offset {match.start()}")
        argument_end = scan_balanced(text, argument_start, "{", "}")
        category = HEADING_COMMANDS[match.group(1)]
        raw = text[argument_start + 1 : argument_end - 1]
        items.append(Item(category, raw, match.start(), argument_end))
        spans.append((match.start(), argument_end))
        scopes.append((match.start(), match.group(1), heading_role(raw)))
    return items, spans, scopes


def heading_role(raw: str) -> str | None:
    value = " ".join(raw.split()).lower()
    if "acknowledg" in value:
        return "acknowledgement"
    if "availability" in value or "data and code" in value or "code availability" in value:
        return "availability"
    if "declaration" in value or "competing interest" in value or "credit" in value:
        return "declaration"
    return None


def paragraph_blocks(text: str) -> list[tuple[int, int, str]]:
    blocks: list[tuple[int, int, str]] = []
    start: int | None = None
    offset = 0
    for line in text.splitlines(keepends=True):
        if line.strip() and start is None:
            start = offset
        if not line.strip() and start is not None:
            raw = text[start:offset]
            blocks.append((start, offset, compact_block(raw)))
            start = None
        offset += len(line)
    if start is not None:
        blocks.append((start, len(text), compact_block(text[start:])))
    return blocks


def compact_block(raw: str) -> str:
    compact = " ".join(line.strip() for line in raw.splitlines() if not line.lstrip().startswith("%"))
    compact = re.sub(r"^\\begin\{document\}\s*", "", compact)
    compact = re.sub(r"\s*\\end\{document\}\s*$", "", compact)
    return compact.strip()


def overlaps(start: int, end: int, spans: list[tuple[int, int]]) -> bool:
    return any(start < span_end and end > span_start for span_start, span_end in spans)


def extract_items(text: str, document_kind: str) -> list[Item]:
    items: list[Item] = []
    spans: list[tuple[int, int]] = []

    for environment in ("abstract", "keyword"):
        category = "abstract" if environment == "abstract" else "keywords"
        for begin_start, begin_end, end_start, end_end in extract_environment(text, environment):
            items.append(Item(category, text[begin_end:end_start], begin_start, end_end))
            spans.append((begin_start, end_end))

    for environment in ("tablenotes", "acknowledgements", "acknowledgments"):
        category = "caption_or_table_note" if environment == "tablenotes" else "acknowledgement"
        for begin_start, begin_end, end_start, end_end in extract_environment(text, environment):
            items.append(Item(category, text[begin_end:end_start], begin_start, end_end))
            spans.append((begin_start, end_end))

    for command, category in (
        (r"\\keywords(?![A-Za-z@])", "keywords"),
        (r"\\caption(?:\*)?(?![A-Za-z@])", "caption_or_table_note"),
        (r"\\tnote(?![A-Za-z@])", "caption_or_table_note"),
    ):
        command_items, command_spans = extract_command_items(text, command, category)
        for item, span in zip(command_items, command_spans):
            if category == "caption_or_table_note" and overlaps(item.start, item.end, [s for s in spans if s[0] <= item.start]):
                continue
            items.append(item)
            spans.append(span)

    captionof_items, captionof_spans = extract_captionof_items(text)
    items.extend(captionof_items)
    spans.extend(captionof_spans)

    heading_items, heading_spans, scopes = extract_heading_items(text)
    items.extend(heading_items)
    spans.extend(heading_spans)
    scopes.sort(key=lambda value: value[0])

    first_heading = min((scope[0] for scope in scopes), default=len(text))
    current_role: str | None = None
    scope_index = 0
    prose_category = "supplementary_prose" if document_kind == "si" else "body_prose"
    for start, end, compact in paragraph_blocks(text):
        if not compact or start < first_heading or overlaps(start, end, spans):
            continue
        while scope_index < len(scopes) and scopes[scope_index][0] <= start:
            _, level, role = scopes[scope_index]
            if level == "section":
                current_role = role
            elif role is not None:
                current_role = role
            scope_index += 1
        if re.match(r"^\\(?:begin|end|section|subsection|subsubsection|caption|label|item|includegraphics|FloatBarrier|toprule|midrule|bottomrule|bibliograph)", compact):
            continue
        if "\\begin{" in compact or "\\end{" in compact or "&" in compact:
            continue
        if compact.startswith(("\\textit{Note:", "\\emph{Note:", "Note:")):
            category = "caption_or_table_note"
        else:
            category = current_role if current_role in ROLE_BY_CATEGORY else prose_category
        items.append(Item(category, compact, start, end))

    unique: dict[tuple[str, int, int], Item] = {}
    for item in items:
        key = (item.category, item.start, item.end)
        if key in unique:
            raise ComparisonError(f"ambiguous duplicate extraction for {item.category} at offset {item.start}")
        unique[key] = item
    return sorted(unique.values(), key=lambda item: (item.start, item.category, item.end))


def reconcile(source_text: str, clean_text: str, document_kind: str, title: str) -> tuple[str, dict[str, object]]:
    source_items = extract_items(source_text, document_kind)
    clean_items = extract_items(clean_text, document_kind)
    source_by_category = {category: [item for item in source_items if item.category == category] for category in CATEGORY_ORDER}
    clean_by_category = {category: [item for item in clean_items if item.category == category] for category in CATEGORY_ORDER}
    changed: list[tuple[Item, Item]] = []
    categories: dict[str, dict[str, int]] = {}
    for category in CATEGORY_ORDER:
        source_group = source_by_category[category]
        clean_group = clean_by_category[category]
        if len(source_group) != len(clean_group):
            raise ComparisonError(
                f"category count mismatch for {category}: {len(source_group)} vs {len(clean_group)}"
            )
        pairs = [(old, new) for old, new in zip(source_group, clean_group) if old.literal != new.literal]
        changed.extend(pairs)
        categories[category] = {
            "source_count": len(source_group),
            "clean_count": len(clean_group),
            "changed_count": len(pairs),
            "emitted_pair_count": len(pairs),
        }
    changed.sort(key=lambda pair: (pair[0].start, pair[0].category))
    lines = [
        "\\clearpage",
        f"\\section*{{{title}}}",
        "\\noindent\\textit{Original text is shown for audit only; the polished item is the delivered article text. Active LaTeX commands remain in their original form.}",
        "\\medskip",
    ]
    category_indices: dict[str, int] = {}
    for old, new in changed:
        display = DISPLAY_CATEGORY[old.category]
        category_indices[old.category] = category_indices.get(old.category, 0) + 1
        index = category_indices[old.category]
        lines.extend([
            f"\\noindent\\textbf{{Comparison {display} {index} --- Original}}\\par",
            old.raw.strip(),
            "\\par\\medskip",
            f"\\noindent\\textbf{{Comparison {display} {index} --- Polished}}\\par",
            new.raw.strip(),
            "\\par\\bigskip",
        ])
    appendix = "\n".join(lines)
    clean_prefix, marker, clean_suffix = clean_text.partition("\\end{document}")
    if not marker:
        raise ComparisonError("missing \\end{document} in clean input")
    comparison_text = clean_prefix + appendix + "\n\\end{document}" + clean_suffix
    appendix_start = len(clean_prefix)
    if normalize_lines(comparison_text[:appendix_start]) != normalize_lines(clean_prefix):
        raise ComparisonError("clean prefix changed before comparison appendix")
    if "\\caption" in appendix:
        raise ComparisonError("caption command leaked into ordinary comparison appendix")
    total_changed = sum(value["changed_count"] for value in categories.values())
    total_emitted = sum(value["emitted_pair_count"] for value in categories.values())
    if total_changed != total_emitted:
        raise ComparisonError(f"changed/emitted reconciliation failed: {total_changed} vs {total_emitted}")
    report: dict[str, object] = {
        "schema": "cmc-all-polish-comparison-v1",
        "document_kind": document_kind,
        "title": title,
        "source_sha256": sha256_bytes(source_text.encode("utf-8")),
        "clean_sha256": sha256_bytes(clean_text.encode("utf-8")),
        "categories": categories,
        "total_changed_count": total_changed,
        "total_emitted_pair_count": total_emitted,
        "clean_prefix_line_normalized_equal": True,
    }
    return comparison_text, report


def sha256_bytes(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest().upper()


def atomic_write(path: Path, data: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary_name: str | None = None
    try:
        with tempfile.NamedTemporaryFile("w", encoding="utf-8", newline="\n", dir=path.parent, delete=False) as handle:
            handle.write(data)
            temporary_name = handle.name
        os.replace(temporary_name, path)
    finally:
        if temporary_name and Path(temporary_name).exists():
            Path(temporary_name).unlink()


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Build a complete paired LaTeX comparison fallback.")
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--clean", type=Path, required=True)
    parser.add_argument("--comparison", type=Path, required=True)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--document-kind", choices=("main", "si"), default="main")
    parser.add_argument("--title", default="Language comparison appendix")
    parser.add_argument("--expected-source-sha256")
    parser.add_argument("--expected-clean-sha256")
    return parser.parse_args(argv)


def run(argv: list[str]) -> int:
    args = parse_args(argv)
    try:
        source_sha = sha256_file(args.source)
        clean_sha = sha256_file(args.clean)
        if args.expected_source_sha256 and source_sha != args.expected_source_sha256.upper():
            raise ComparisonError(f"source hash gate failed: {source_sha}")
        if args.expected_clean_sha256 and clean_sha != args.expected_clean_sha256.upper():
            raise ComparisonError(f"clean hash gate failed: {clean_sha}")
        source_text = args.source.read_text(encoding="utf-8")
        clean_text = args.clean.read_text(encoding="utf-8")
        comparison_text, report = reconcile(source_text, clean_text, args.document_kind, args.title)
        report["source_sha256"] = source_sha
        report["clean_sha256"] = clean_sha
        report["source_name"] = args.source.name
        report["clean_name"] = args.clean.name
        atomic_write(args.comparison, comparison_text)
        atomic_write(args.report, json.dumps(report, indent=2, sort_keys=True) + "\n")
        print(
            "comparison_fallback=paired-categories "
            f"changed={report['total_changed_count']} emitted={report['total_emitted_pair_count']}"
        )
        return 0
    except (ComparisonError, OSError, UnicodeError) as error:
        print(f"comparison_error={error}")
        return 2


if __name__ == "__main__":
    raise SystemExit(run(sys.argv[1:]))
