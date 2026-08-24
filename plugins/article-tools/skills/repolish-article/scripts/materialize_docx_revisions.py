from __future__ import annotations

import argparse
import zipfile
from pathlib import Path

from lxml import etree


W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
NS = {"w": W_NS}
W = f"{{{W_NS}}}"


def unwrap(node: etree._Element) -> None:
    parent = node.getparent()
    if parent is None:
        return
    index = parent.index(node)
    for child in list(node):
        node.remove(child)
        parent.insert(index, child)
        index += 1
    parent.remove(node)


def remove(node: etree._Element) -> None:
    parent = node.getparent()
    if parent is not None:
        parent.remove(node)


def materialize_xml(data: bytes, mode: str) -> tuple[bytes, int]:
    parser = etree.XMLParser(remove_blank_text=False)
    root = etree.fromstring(data, parser)
    changed = 0
    if mode == "accept":
        for tag in ("del", "moveFrom"):
            nodes = list(root.xpath(f".//w:{tag}", namespaces=NS))
            changed += len(nodes)
            for node in nodes:
                remove(node)
        for tag in ("ins", "moveTo"):
            nodes = list(root.xpath(f".//w:{tag}", namespaces=NS))
            changed += len(nodes)
            for node in nodes:
                unwrap(node)
    else:
        for tag in ("ins", "moveTo"):
            nodes = list(root.xpath(f".//w:{tag}", namespaces=NS))
            changed += len(nodes)
            for node in nodes:
                remove(node)
        for tag in ("del", "moveFrom"):
            nodes = list(root.xpath(f".//w:{tag}", namespaces=NS))
            changed += len(nodes)
            for node in nodes:
                unwrap(node)
        for node in root.xpath(".//w:delText", namespaces=NS):
            node.tag = W + "t"
    for node in list(root.xpath(".//w:trackRevisions", namespaces=NS)):
        remove(node)
    remaining = sum(
        len(root.xpath(f".//w:{tag}", namespaces=NS))
        for tag in ("ins", "del", "moveTo", "moveFrom", "delText")
    )
    if remaining:
        raise RuntimeError(f"revision materialization left {remaining} revision nodes")
    return etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone="yes"), changed


def materialize_docx(source: Path, output: Path, mode: str) -> int:
    if source.resolve() == output.resolve():
        raise ValueError("output must differ from source")
    output.parent.mkdir(parents=True, exist_ok=True)
    total = 0
    with zipfile.ZipFile(source, "r") as zin, zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as zout:
        for entry in zin.infolist():
            data = zin.read(entry.filename)
            if entry.filename.startswith("word/") and entry.filename.endswith(".xml"):
                try:
                    data, changed = materialize_xml(data, mode)
                    total += changed
                except etree.XMLSyntaxError:
                    pass
            zout.writestr(entry, data)
    return total


def main() -> None:
    parser = argparse.ArgumentParser(description="Materialize DOCX tracked revisions without opening Word or WPS.")
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--mode", choices=("accept", "reject"), required=True)
    args = parser.parse_args()
    changed = materialize_docx(args.source, args.output, args.mode)
    print(f"mode={args.mode} revision_wrappers={changed} output={args.output}")


if __name__ == "__main__":
    main()
