# Format-Specific Validation

Read this file only when generating and validating final deliverables. The default is one final validation cycle, not continuous validation during polishing.

## Proportional validation rule

For prose-only polishing, validate what can actually be damaged:

1. scientific meaning and qualifications;
2. protected literal objects;
3. document structure and build/render success;
4. visible final-page quality;
5. clean/comparison equivalence.

Do not create baseline builds, synthetic failure tests, evidence matrices, per-paragraph hashes, or repeated full scans when the normal final checks pass. Escalate only after a real unexplained failure.

## Delivery guard

Run the bundled `scripts/delivery_guard.py verify` command against the
`.repolish-guard.json` manifest after writing the final outputs. A non-zero exit
is an incomplete delivery: do not declare completion or silently fall back to
editing the authoritative source. The guard checks authoritative source/project
hashes, the project file inventory, the versioned delivery directory, the
route-specific required files, the working copy, and the generated-file/source
hash entries in `polishing-status.md`. It complements rather than replaces the
protected-object, build, render, and clean/comparison checks below.

## Protected-object comparison

Extract protected objects from the frozen source and final clean manuscript in reading/source order. Compare each occurrence by:

- object class, such as number, unit, citation, label, reference, equation/math span, metadata field, or document field;
- literal value as represented in the source.

Require equal ordered sequences and equal multiplicities. Report added, missing, rewritten, or reordered objects with nearby source/output context.

Positions, line numbers, XML offsets, and character offsets are diagnostic metadata only. Prose edits naturally move later objects; therefore, never include positions in equality, hashing, or mismatch counts.

Preserve distinctions such as `twelve` versus `12`, decimal precision, signs, ranges, percentage forms, unit forms, citation keys, labels, and repeated occurrences. Normalize only transport artifacts such as equivalent XML entity encoding.

If extraction is uncertain, inspect the affected structure directly. Do not broaden the protected set merely to collect more diagnostics, and do not weaken literal comparison after seeing a failure.

## LaTeX final validation

1. Generate the comparison from the frozen source tree and validated clean tree.
2. Prefer a command-aware diff that protects citations, references, math, labels, environments, and custom macros.
3. If the diff damages commands or cannot compile, use paired original/polished blocks with intact active LaTeX commands and a clear legend. Do not apply paragraph-wide strikeout to macro-bearing text.
4. Compile the clean and comparison projects from clean build states in the copied delivery trees.
5. Inspect final logs for compilation errors, missing files, unresolved references/citations, damaged commands, or unexplained stderr.
6. Render and inspect every final page once for missing content, overflow, broken figures/tables/equations, clipped markup, or other visible damage.
7. Confirm that ignoring the original/deleted portions of the comparison yields the same polished prose as the clean source.

### Reusable comparison fallback contract

When the command-aware diff route is unavailable, use
`scripts/build_latex_comparison_fallback.py` rather than an ad hoc extractor.
The comparison run must:

- freeze and verify authoritative-source and accepted-clean SHA-256 values both
  before generation and before delivery;
- probe `latexdiff --version` once, record exit code/stdout/stderr, and move
  directly to the bundled fallback after a failed probe without retrying it;
- pair every supported category in source order: abstract, keywords,
  section/subsection/subsubsection headings, body or supplementary prose,
  captions/table notes, acknowledgements, availability, and declarations;
- emit a JSON report with source/clean/changed/emitted counts for every category
  (including zero-count categories) and require `changed_count ==
  emitted_pair_count` per category and overall;
- fail closed on category-count mismatches, unbalanced braces, ambiguous
  extraction, protected-command leakage, or an unequal clean prefix; the clean
  text before `\\end{document}` must be byte-equivalent after line-ending
  normalization;
- render caption/table-note payloads as ordinary appendix prose while retaining
  active nested LaTeX commands, never as an out-of-float `\\caption` command.

Resolve Poppler once per run and record the selected executable, any bundled
fallback, exit code, and stderr for every page-render command. Empty stderr is
the default gate. A non-empty stream is admissible only when it is captured and
explicitly classified as benign scheduler/tool text in the status file. When
the reusable fallback is changed, run its focused RED/GREEN tests plus the
smallest accepted clean-fixture parser/determinism regression; normal prose-only
polishing does not create these tests or a baseline build.

Do not compile an untouched baseline unless the final build fails and a baseline is needed to distinguish a source/environment problem from a polishing regression.

## DOCX comparison contract

Create genuine OOXML tracked revisions. Require:

- at least one insertion and deletion when text changed;
- changed paragraphs represented by tracked content;
- accepting revisions in a disposable copy yields the clean DOCX text;
- rejecting revisions in a disposable copy yields the frozen source DOCX text;
- styles, sections, tables, figures, equations, fields, comments, and relationships remain intact.

Use `scripts/materialize_docx_revisions.py` for application-independent disposable acceptance/rejection checks. Never accept or reject revisions in the delivered comparison file.

Word or WPS may normalize application-owned XML. Compare matched disposable pairs after identical treatment and require any normalization to be symmetric and unrelated to prose, formulas, fields, numbers, or relationships.

## Microsoft Word route

Use Word when requested or when no application is specified and Word is available.

1. Export the clean document and the comparison with visible markup.
2. Confirm expected tracked insertions and deletions exist.
3. Perform disposable accept/reject checks against matched Word-round-tripped baselines only when application normalization prevents direct comparison.
4. Confirm a representative deleted phrase and inserted replacement are visible in the comparison export, while only the polished phrase appears in the clean export.
5. Inspect every final page once and record Word version, page counts, revision counts, result, stderr, and fallback in `polishing-status.md`.

## WPS Office route

Use WPS when requested or when Word is unavailable.

1. Export the clean document and comparison with all revisions visible. Probe the installed Writer interface rather than assuming one program identifier.
2. Verify insertions/deletions from OOXML, not only the displayed count.
3. Use disposable accept/reject checks. If automation cannot control revision markup reliably, use the WPS review/export interface and record the controlled fallback.
4. Confirm representative deleted and inserted phrases in the comparison export.
5. Inspect every final page once and record WPS version, page counts, revision counts, result, stderr, and fallback.

If the selected application cannot produce a verified markup render, try the other supported route. If neither succeeds, preserve valid DOCX outputs and report the precise incomplete gate; do not substitute colored text for tracked revisions.

## Failure escalation

When a final check genuinely fails:

1. freeze the affected output, command result, stderr, and relevant hashes;
2. compare the failure with the smallest useful passing control;
3. separate symptom, direct mechanism, and root cause;
4. repair the smallest uniformly affected scope;
5. rerun the failed check and one representative control;
6. run a focused RED/GREEN regression only if reusable validation or conversion code was changed.

Do not restart paragraph polishing, reset completed coverage, recompute unaffected outputs, or build a broad test matrix unless the root cause can affect them. A local prose correction requires a local fidelity and transition check followed by regeneration of the final clean/comparison deliverables and their ordinary final checks; it does not require rereading or rewriting unrelated paragraphs.

If the same style defect may recur, search specifically for that defect and review only confirmed matches. Expand to a complete new polishing pass only when the source changed, recovery state is unusable, or evidence shows that most prior language decisions are invalid.
