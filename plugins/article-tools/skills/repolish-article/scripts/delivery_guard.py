#!/usr/bin/env python3
"""Prepare and verify guarded repolish-article delivery trees.

The guard is intentionally narrow: it does not polish manuscripts or validate
their scientific content.  It creates a versioned delivery directory with a
working copy, records immutable-source hashes, and fail-closes when the source
changes or the route-specific deliverables are incomplete.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


SCHEMA = "repolish-article-delivery-guard-v1"
VERSION_PATTERN = re.compile(r"^(?P<stem>.+)-repolish-article-v(?P<number>\d+)$")


class GuardError(RuntimeError):
    """Raised when a delivery guard invariant is not satisfied."""


def resolved(path: Path) -> Path:
    return path.expanduser().resolve()


def is_within(path: Path, parent: Path) -> bool:
    try:
        path.relative_to(parent)
        return True
    except ValueError:
        return False


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest().upper()


def atomic_write_json(path: Path, payload: dict[str, Any]) -> None:
    temporary = path.with_name(f".{path.name}.tmp")
    temporary.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    temporary.replace(path)


def source_files(source: Path, document_format: str, project_root: Path | None) -> list[Path]:
    if document_format == "latex-project":
        if project_root is None:
            raise GuardError("--project-root is required for latex-project")
        files = []
        for path in project_root.rglob("*"):
            if not path.is_file() or ".git" in path.parts:
                continue
            relative_parts = path.relative_to(project_root).parts
            if any(is_delivery_directory(part, source.stem) for part in relative_parts):
                continue
            files.append(path)
        if not files:
            raise GuardError(f"project root contains no files: {project_root}")
        return sorted(files)
    return [source]


def is_delivery_directory(name: str, stem: str) -> bool:
    match = VERSION_PATTERN.match(name)
    return bool(match and match.group("stem") == stem)


def project_copy_ignore(stem: str):
    def ignore(directory: str, names: list[str]) -> set[str]:
        return {
            name
            for name in names
            if name == ".git" or is_delivery_directory(name, stem)
        }

    return ignore


def required_files(stem: str, document_format: str) -> list[str]:
    common = ["terminology-ledger.md", "author-checklist.md", "polishing-status.md"]
    if document_format == "docx":
        return [f"{stem}-polished-clean.docx", f"{stem}-polished-comparison.docx", *common]
    if document_format == "latex-single":
        return [
            f"{stem}-polished-clean.tex",
            f"{stem}-polished-clean.pdf",
            f"{stem}-polished-comparison.tex",
            f"{stem}-polished-comparison.pdf",
            *common,
        ]
    if document_format == "latex-project":
        return [
            f"{stem}-polished-clean",
            f"{stem}-polished-comparison",
            f"{stem}-polished-clean.pdf",
            f"{stem}-polished-comparison.pdf",
            *common,
        ]
    raise GuardError(f"unsupported document format: {document_format}")


def next_delivery_dir(parent: Path, stem: str) -> Path:
    parent.mkdir(parents=True, exist_ok=True)
    used: set[int] = set()
    prefix = f"{stem}-repolish-article-v"
    for candidate in parent.iterdir():
        if not candidate.is_dir() or not candidate.name.startswith(prefix):
            continue
        match = VERSION_PATTERN.match(candidate.name)
        if match and match.group("stem") == stem:
            used.add(int(match.group("number")))
    number = 1
    while number in used:
        number += 1
    return parent / f"{stem}-repolish-article-v{number:02d}"


def prepare(args: argparse.Namespace) -> int:
    source = resolved(args.source)
    if not source.is_file():
        raise GuardError(f"source is not a file: {source}")

    project_root: Path | None = None
    if args.document_format == "latex-project":
        project_root = resolved(args.project_root) if args.project_root else source.parent
        if not project_root.is_dir():
            raise GuardError(f"project root is not a directory: {project_root}")
        if not is_within(source, project_root):
            raise GuardError("source must be inside --project-root")

    output_parent = resolved(args.output_parent) if args.output_parent else (
        project_root if project_root is not None else source.parent
    )
    if not output_parent.is_dir() and output_parent.exists():
        raise GuardError(f"output parent is not a directory: {output_parent}")
    if project_root is not None and not is_within(output_parent, project_root):
        raise GuardError("output parent must be inside the authoritative project root")

    stem = source.stem
    delivery_dir = next_delivery_dir(output_parent, stem)
    try:
        delivery_dir.mkdir(parents=False)
    except FileExistsError:
        # A concurrent preparation must never reuse or overwrite a delivery.
        return prepare(args)

    files = source_files(source, args.document_format, project_root)
    work_root = delivery_dir / ".repolish-work"
    work_root.mkdir()
    if project_root is None:
        working_source = work_root / source.name
        shutil.copy2(source, working_source)
    else:
        working_project = work_root / project_root.name
        shutil.copytree(project_root, working_project, ignore=project_copy_ignore(stem))
        working_source = working_project / source.relative_to(project_root)

    manifest = {
        "schema": SCHEMA,
        "prepared_at_utc": datetime.now(timezone.utc).isoformat(),
        "document_format": args.document_format,
        "stem": stem,
        "source_path": str(source),
        "source_root": str(project_root) if project_root is not None else None,
        "output_dir": str(delivery_dir),
        "working_source": str(working_source),
        "required_files": required_files(stem, args.document_format),
        "source_files": [
            {"path": str(path), "sha256": sha256_file(path)}
            for path in files
        ],
    }
    manifest_path = delivery_dir / ".repolish-guard.json"
    atomic_write_json(manifest_path, manifest)
    print(f"delivery_dir={delivery_dir}")
    print(f"working_source={working_source}")
    print(f"manifest={manifest_path}")
    return 0


def load_manifest(path: Path) -> dict[str, Any]:
    if not path.is_file():
        raise GuardError(f"manifest does not exist: {path}")
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise GuardError(f"cannot read manifest: {path}: {error}") from error
    if not isinstance(payload, dict) or payload.get("schema") != SCHEMA:
        raise GuardError(f"unsupported or invalid manifest: {path}")
    return payload


def verify_source_hashes(manifest: dict[str, Any]) -> int:
    entries = manifest.get("source_files")
    if not isinstance(entries, list) or not entries:
        raise GuardError("manifest has no source hashes")
    checked = 0
    for entry in entries:
        if not isinstance(entry, dict) or not isinstance(entry.get("path"), str) or not isinstance(entry.get("sha256"), str):
            raise GuardError("manifest contains an invalid source hash entry")
        path = resolved(Path(entry["path"]))
        if not path.is_file():
            raise GuardError(f"authoritative source file is missing: {path}")
        actual = sha256_file(path)
        if actual != entry["sha256"].upper():
            raise GuardError(f"authoritative source changed: {path} (expected {entry['sha256']}, got {actual})")
        checked += 1
    return checked


def verify_source_inventory(manifest: dict[str, Any]) -> None:
    if manifest.get("document_format") != "latex-project":
        return
    source_root_value = manifest.get("source_root")
    source_path_value = manifest.get("source_path")
    entries = manifest.get("source_files")
    if not isinstance(source_root_value, str) or not isinstance(source_path_value, str) or not isinstance(entries, list):
        raise GuardError("manifest is missing the LaTeX project source inventory")
    source_root = resolved(Path(source_root_value))
    source_path = resolved(Path(source_path_value))
    current = {str(path) for path in source_files(source_path, "latex-project", source_root)}
    recorded = {
        entry["path"]
        for entry in entries
        if isinstance(entry, dict) and isinstance(entry.get("path"), str)
    }
    if current != recorded:
        added = sorted(current - recorded)
        removed = sorted(recorded - current)
        details: list[str] = []
        if added:
            details.append("added=" + ",".join(added))
        if removed:
            details.append("removed=" + ",".join(removed))
        raise GuardError("authoritative project file inventory changed: " + "; ".join(details))


def verify_required_files(delivery_dir: Path, manifest: dict[str, Any]) -> int:
    document_format = manifest.get("document_format")
    stem = manifest.get("stem")
    if not isinstance(document_format, str) or not isinstance(stem, str):
        raise GuardError("manifest is missing document format or stem")
    expected = required_files(stem, document_format)
    declared = manifest.get("required_files")
    if declared != expected:
        raise GuardError("manifest required-files list does not match its document format")

    missing: list[str] = []
    for relative in expected:
        target = delivery_dir / relative
        if relative.endswith(".md") or relative.endswith(".docx") or relative.endswith(".tex") or relative.endswith(".pdf"):
            valid = target.is_file() and target.stat().st_size > 0
        else:
            valid = target.is_dir() and any(path.is_file() for path in target.rglob("*"))
        if not valid:
            missing.append(relative)
    if missing:
        raise GuardError("missing or empty deliverables: " + ", ".join(missing))

    status = delivery_dir / "polishing-status.md"
    status_text = status.read_text(encoding="utf-8").lower()
    if "sha" not in status_text or "generated" not in status_text:
        raise GuardError("polishing-status.md must record source hashes and generated files")
    unlisted = [relative for relative in expected if relative.lower() not in status_text]
    if unlisted:
        raise GuardError("polishing-status.md does not list: " + ", ".join(unlisted))
    return len(expected)


def verify(args: argparse.Namespace) -> int:
    manifest_path = resolved(args.manifest)
    manifest = load_manifest(manifest_path)
    delivery_dir = resolved(Path(str(manifest.get("output_dir", ""))))
    if not delivery_dir.is_dir():
        raise GuardError(f"delivery directory does not exist: {delivery_dir}")
    if manifest_path.parent != delivery_dir:
        raise GuardError("manifest must be stored at the root of its delivery directory")

    stem = manifest.get("stem")
    if not isinstance(stem, str):
        raise GuardError("manifest is missing stem")
    match = VERSION_PATTERN.match(delivery_dir.name)
    if not match or match.group("stem") != stem:
        raise GuardError(f"delivery directory has the wrong name: {delivery_dir.name}")

    source_root_value = manifest.get("source_root")
    if source_root_value:
        source_root = resolved(Path(str(source_root_value)))
        if not is_within(delivery_dir, source_root) or delivery_dir == source_root:
            raise GuardError("delivery directory must be inside the authoritative project root")

    verify_source_inventory(manifest)
    checked_sources = verify_source_hashes(manifest)
    checked_outputs = verify_required_files(delivery_dir, manifest)
    working_source = manifest.get("working_source")
    if not isinstance(working_source, str) or not resolved(Path(working_source)).exists():
        raise GuardError("guarded working copy is missing")

    print(
        f"delivery_guard=pass output_dir={delivery_dir} "
        f"source_files={checked_sources} required_files={checked_outputs}"
    )
    return 0


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Prepare and verify a guarded repolish-article delivery.")
    subparsers = parser.add_subparsers(dest="command", required=True)

    prepare_parser = subparsers.add_parser("prepare", help="create a versioned delivery and working copy")
    prepare_parser.add_argument("--source", type=Path, required=True)
    prepare_parser.add_argument("--format", dest="document_format", choices=("docx", "latex-single", "latex-project"), required=True)
    prepare_parser.add_argument("--project-root", type=Path)
    prepare_parser.add_argument("--output-parent", type=Path)
    prepare_parser.set_defaults(handler=prepare)

    verify_parser = subparsers.add_parser("verify", help="fail closed unless source and deliverables are valid")
    verify_parser.add_argument("--manifest", type=Path, required=True)
    verify_parser.set_defaults(handler=verify)
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv if argv is not None else sys.argv[1:])
    try:
        return args.handler(args)
    except (GuardError, OSError, ValueError) as error:
        print(f"delivery_guard=fail reason={error}")
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
