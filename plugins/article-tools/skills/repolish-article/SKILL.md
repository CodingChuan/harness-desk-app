---
name: repolish-article
description: Polish a complete academic manuscript paragraph by paragraph for DOCX or LaTeX, then deliver clean and comparison versions plus terminology, author-check, and status files. Use only when the user explicitly invokes `$repolish-article`; do not trigger for ordinary paragraph or section polishing.
---

# Repolish Article Full-Manuscript Polishing

Version: **v1.3 Test**

## Core rule

Prioritize polishing quality. Use proportional validation for prose-only work: protect scientific content and document structure, but do not turn routine polishing into a code-style audit.

- Run only after explicit invocation with `$repolish-article`.
- Apply the self-contained method in this skill; do not invoke or depend on `nature-polishing` at runtime.
- Read [references/method-routing.md](references/method-routing.md) and [references/polishing-checklist.md](references/polishing-checklist.md) before editing. Read [references/format-validation.md](references/format-validation.md) before final delivery generation.
- Preserve the manuscript language unless the user requests translation.
- Detect DOCX or LaTeX automatically.
- Treat the source as immutable and write into the next unused `<stem>-repolish-article-vNN` directory.

## Scope

Polish the abstract, keywords, section headings, main prose, captions and notes, prose footnotes/endnotes, acknowledgements, contribution statements, availability statements, and supplementary prose.

Preserve exactly:

- the article title;
- the reference list and bibliography database;
- author and affiliation metadata, identifiers, DOIs, and accession numbers;
- citations and citation keys, labels, cross-references, equations, variables, numerical results, units, and figure/table numbering.

Polish prose around protected objects without adding, deleting, rewriting, or reordering them. Put suspected source errors in `author-checklist.md` instead of silently correcting them.

## Scientific integrity

- Preserve the scientific question, claim strength, causal direction, evidence, uncertainty, limitations, and authorial position.
- Never invent data, references, methods, mechanisms, novelty, interpretations, or unsupported transitions.
- Flag evidentiary or structural gaps that language editing cannot safely repair.
- Preserve the author's technical voice; avoid generic, promotional, mechanical, or ornate prose.

## Common-language and finite-verb preference

- Keep technical precision first. For a technical name or defined term, use the author's definition, then the meaning supported by the manuscript, then the relevant terminology library, and only then the safest common source form. Do not replace a precise technical term with a vague everyday synonym.
- For general prose, prefer common, concrete words and short direct expressions when the meaning is unchanged. Replace inflated choices with ordinary equivalents where appropriate (for example, `use` rather than `utilize` or `help` rather than `facilitate`).
- Prefer an explicit subject and a clear finite verb for the main action when that choice improves clarity. A finite passive is also a clear finite-verb construction when the process, object, result, or condition matters more than the actor; treat participial clauses and stacked `-ing`/`-ed` modifiers as choices to check, not as a default sentence pattern.
- When an avoidable participial structure hides the actor or relation, recast it with a preposition phrase (`with`, `by`, `through`, `under`, `after`, `before`, `within`, or `among`) or a short finite clause. Do not force a preposition into an awkward or ungrammatical sentence.
- Keep an `-ing` or `-ed` form when it is a fixed technical term, a required adjective, or the clearest grammatical choice. This is a preference for readable action sentences, not an absolute ban on those word forms.
- Prefer one simple proposition per sentence when several actions are packed together, while preserving logical links, evidence, uncertainty, and scope conditions.

## Passive-voice calibration

- Keep a clear passive when the process, object, result, or condition is the point; when the actor is unknown, obvious, shared, or irrelevant; or when a disciplinary convention favors the passive. This commonly includes method and procedure descriptions (`Samples were collected at 10-min intervals`), mathematical statements (`The estimate is bounded by ...`), and result-focused prose (`A lower error was observed`).
- Prefer an active voice when naming a specific actor, decision, comparison, or responsibility makes the sentence clearer or shorter (`We selected the regularization weight` rather than hiding that decision).
- Change a passive sentence only when it hides a relevant actor, creates ambiguity, adds redundant words, forms a mechanical chain of `be` + `-ed` clauses, or repeats a qualification already stated. Do not rewrite a clear passive merely to increase the number of active subjects.
- Treat `-ing` and `-ed` forms as grammatical choices, not automatic defects. Keep technical terms, fixed adjectives, natural passive forms, and the clearest structure; target only avoidable participial clauses and stacked modifiers.
- Do not force a preposition or an active rewrite when the result is less natural, less precise, or less aligned with the section's purpose. Apply this decision once during paragraph editing and once during the final naturalness pass, repairing confirmed cases locally.

## Calibrated qualification and boundary placement

- Give each material uncertainty, limitation, scope condition, and claim-strength
  boundary a qualification budget: preserve it at least once, at the point where
  the reader must use it to interpret the claim or evidence. Do not repeat an
  equivalent caveat merely because the same topic appears in another section.
- Prefer one primary boundary statement for each claim or evidence chain.
  Later mentions must be shorter, serve a different section function, or be
  omitted when they add no information. Never remove a qualification that
  materially prevents overclaiming.
- Remove stacked or semantically equivalent hedges and defensive disclaimers,
  including forms such as `may potentially`, `could possibly`, repeated `does
  not establish`, or multiple adjacent statements that negate the same claim.
  Replace them with the clearest calibrated wording supported by the source.
- Assign qualification work by section: the Abstract states scope once;
  Methods define protocol assumptions and qualification criteria; Results report
  evidence and its immediate conditions; Discussion interprets and consolidates
  limitations; Conclusion gives only the final necessary boundary.
- During a whole-manuscript check, search for a confirmed repeated caveat motif,
  retain the clearest or highest-value placement, and repair only those local
  occurrences. Do not restart polishing or perform a blanket rewrite.

## Default lightweight workflow

### 1. Prepare the source and route

1. Run the bundled `scripts/delivery_guard.py prepare` before opening the source for editing. Resolve the script to an absolute path first. Use `--format docx` for DOCX, `--format latex-single` for a single-file LaTeX input, and `--format latex-project --project-root <project-root>` for a multi-file project.
2. Treat the returned `working_source` (or copied project containing it) as the only editable manuscript. Never write to the authoritative source path or the authoritative project tree. The guard creates the next unused `<stem>-repolish-article-vNN` directory directly inside the user's project directory and records source hashes in `.repolish-guard.json`. All polished deliverables are written inside that directory.
3. Record the guard's source paths and SHA-256 hashes in `polishing-status.md`; do not create duplicate evidence files unless a failure requires them.
4. Identify language, paper type, section structure, and target style, then apply `method-routing.md`.
5. Exclude the title, metadata, references, bibliography, and other protected regions before editing.
6. Load only the relevant terminology library:
   - [references/terminology/computer-science.md](references/terminology/computer-science.md) for substantive computer-science content;
   - [references/terminology/applied-mathematics.md](references/terminology/applied-mathematics.md) for substantive applied-mathematics content;
   - both only when both fields materially contribute to the methods or claims.

Do not read either 100-paper evidence corpus during ordinary polishing. Use a corpus only for provenance maintenance or a genuine unresolved terminology ambiguity.

### 2. Establish terminology and coverage

Read the manuscript once and create a concise `terminology-ledger.md` containing only recurring or decision-relevant terms. Record canonical form, source variants, adopted decision, and protected exceptions. Follow this precedence:

1. the author's explicit definition and intended distinction;
2. field meaning supported by the manuscript;
3. the relevant terminology library;
4. the dominant safe source form.

Count included paragraphs by section and record the counts in `polishing-status.md`. Stable paragraph identifiers may be used while working, but do not create per-paragraph hashes or a large persistent inventory by default.

For a very long manuscript or an interruption-prone run, create a small `polishing-checkpoint.yaml` containing the source hash, workflow version, last completed section/paragraph, section counts, and unresolved issues. Update it at section boundaries or before interruption—not after every paragraph. The checkpoint is a recovery aid, not a required final deliverable.

### 3. Polish every paragraph in source order

For each included paragraph:

1. Read it with its section purpose and immediate neighboring context.
2. Identify its function and main language problem.
3. Apply: `paper type -> section job -> paragraph logic -> claim/evidence/boundary -> sentence polish`.
4. Improve grammar, precision, concision, cohesion, emphasis, and academic register.
5. Remove mechanical, AI-like, verbose, awkward, repetitive, or unnatural wording.
6. Split genuinely overloaded sentences while preserving a natural mixture of short and long sentences.
7. Compare the revised paragraph directly with its source for scientific fidelity and obvious protected-object changes.

Do not run a full-manuscript validator, create a hash, or write a checkpoint after each paragraph. Keep a simple reviewed/changed count for the current section. Review unchanged paragraphs as part of coverage.

### 4. Close each section

After each section, check transitions, topic progression, unnecessary repetition, claim–evidence–boundary alignment, terminology, and fidelity. Update the section counts and optional recovery checkpoint once.

### 5. Run whole-manuscript editorial passes

After all paragraphs are complete, run these editorial passes once:

1. **Coherence:** repair weak handoffs, duplicated setup, and unsupported topic jumps.
2. **Naturalness:** remove formulaic, AI-like, verbose, awkward, repetitive, or overworked language and fix sentence rhythm.
3. **Consistency:** unify terminology, professional names, abbreviations, capitalization, hyphenation, units, symbols, tense, and narrative perspective.
4. **Fidelity:** compare final claims, evidence, limitations, and scientific meaning with the source.

Treat “AI-like” as a direct style diagnosis, never an AI-detector score.

### 6. Run final technical validation once

Apply `format-validation.md` to the completed clean manuscript:

- compare the ordered sequence of protected object **type and literal value** between source and clean output;
- use source/output positions only to locate a mismatch, never as equality criteria;
- compile or render the final clean and comparison outputs;
- inspect final logs and final pages for actual errors or visible damage;
- verify that the comparison resolves to the same polished prose as the clean output.

Do not create synthetic RED/GREEN tests, baseline builds, per-paragraph validation reports, or repeated full scans during a normal successful polishing run.

If a real failure occurs, freeze only the relevant output and error evidence, determine whether the fault is in the manuscript, conversion/build environment, or validator, and apply the smallest uniform repair. Add a focused regression test only when repairing a reusable script or validator. Never weaken scientific-content protection to make a failure disappear.

### 6a. LaTeX comparison hardening

For every LaTeX comparison generation, apply the reusable contract in
`scripts/build_latex_comparison_fallback.py`:

1. Hash the authoritative source and accepted clean input before generation and
   again before delivery. Pass expected values with
   `--expected-source-sha256` and `--expected-clean-sha256`; a mismatch is a
   fail-closed stop, not permission to pair different manuscript versions.
2. Probe `latexdiff` once per run (`latexdiff --version`) and capture its exit
   code and both streams. If it is unavailable or unusable, record the single
   failure and invoke the bundled fallback directly; do not retry the same
   preferred route.
3. Run the fallback separately for the main manuscript and SI with
   `--document-kind main` or `--document-kind si`. Its JSON report must include
   equal source/clean counts and changed/emitted counts for abstract, keywords,
   section/subsection/subsubsection headings, body or supplementary prose,
   captions/table notes, acknowledgements, availability, and declarations.
   Every category is reconciled even when its count is zero. Any unbalanced,
   ambiguous, or unreconciled input fails without promoting a comparison.
4. Require the clean TeX text before `\\end{document}` to be an exact
   line-ending-normalized prefix of the comparison source. Changed items are
   emitted once as paired original/polished blocks with active LaTeX commands;
   caption text is ordinary appendix prose rather than an out-of-float
   `\\caption` command.
5. Resolve Poppler once. Capture the selected executable, fallback route, exit
   code, and stderr for every render. The default gate requires empty stderr.
   A non-empty stream is acceptable only when it is fully captured and
   explicitly classified as benign scheduler/tool text that does not affect
   validity; every other non-empty stream fails the gate.

The normal lightweight workflow does not run these synthetic tests. When the
reusable comparison script is changed, run its focused RED/GREEN tests and the
smallest accepted clean-fixture parser regression before rebuilding any
comparison PDF.

### 7. Repair locally; do not restart polishing

Treat a post-polishing finding as a repair task, not a new full-manuscript polishing cycle.

1. Identify the smallest affected paragraph, neighboring transition, section, protected object, or output-generation component.
2. Modify only that affected scope. Include an adjacent paragraph only when needed to preserve a transition.
3. Recheck the changed paragraph against its source, then check the affected local transition or section.
4. Rerun only the failed technical check and the smallest relevant passing control. If the final text changed, refresh the clean/comparison outputs and run the single final protected-object and build/render checks on the resulting deliverables.
5. Record the repair in `polishing-status.md`; do not reset reviewed counts or repeat unaffected paragraph passes.

For a repeated style pattern, search the completed manuscript for that specific pattern and repair only confirmed occurrences. A manuscript-wide search or consistency scan does not authorize rewriting every paragraph again.

Restart from the beginning only when at least one of these conditions holds:

- the authoritative source manuscript changed materially;
- the polished working copy or recovery state is corrupt or unavailable;
- a systematic error affects most of the manuscript and invalidates the prior language decisions;
- the user explicitly requests a complete new pass.

Do not restart merely because one paragraph, transition, term, comparison marker, protected token, compilation step, or rendered page fails.

### 8. Mandatory delivery guard

After all final outputs and `polishing-status.md` are written, run the bundled guard's verification command against the manifest created in the delivery directory:

```text
python <skill-root>/scripts/delivery_guard.py verify \
  --manifest <delivery-dir>/.repolish-guard.json
```

The command must exit with status 0 before completion can be declared. It fail-closes when the authoritative source or any authoritative project file changed, the delivery directory is not the guarded version directory, a required output is missing or empty, the working copy is missing, or `polishing-status.md` does not list the generated files and source hashes. A non-zero result means the task is incomplete; repair only inside the guarded delivery tree and rerun verification. This guard does not replace the protected-object, compilation, rendering, or clean/comparison equivalence checks above; record those results in `polishing-status.md` as before.

## Deliverables

### DOCX input

- `<stem>-polished-clean.docx`
- `<stem>-polished-comparison.docx` with genuine tracked revisions
- `terminology-ledger.md`
- `author-checklist.md`
- `polishing-status.md`

Use Microsoft Word or WPS Office according to the user's choice; otherwise prefer Word and fall back to WPS. The clean and comparison documents must be semantically identical after accepting revisions.

### Single-file LaTeX input

- `<stem>-polished-clean.tex`
- `<stem>-polished-clean.pdf`
- `<stem>-polished-comparison.tex`
- `<stem>-polished-comparison.pdf`
- `terminology-ledger.md`
- `author-checklist.md`
- `polishing-status.md`

### Multi-file LaTeX input

- `<stem>-polished-clean/` as a complete buildable project
- `<stem>-polished-comparison/` as a complete buildable comparison project
- `<stem>-polished-clean.pdf`
- `<stem>-polished-comparison.pdf`
- `terminology-ledger.md`
- `author-checklist.md`
- `polishing-status.md`

Preserve relative paths, commands, environments, macros, labels, citation keys, bibliography files, equations, floats, figures, styles, and other required dependencies. Compile only copied delivery trees.

## Markdown file contents

### `terminology-ledger.md`

List canonical term, source variants, adopted decision, and protected exceptions. Include locations only where they help resolve a real ambiguity or correction; do not enumerate every occurrence routinely.

### `author-checklist.md`

List only matters requiring author judgment: ambiguous terminology, unsupported transitions, claim–evidence conflicts, suspected source errors, and unresolved reference issues. Give enough location context for the author to find each item.

### `polishing-status.md`

Record source identity and hashes, included/excluded scope, per-section paragraph counts, reviewed/changed/unchanged totals, generated files, final compilation/rendering results, protected-object result, failures/fallbacks, and unprocessed content.

## Completion gates

Declare completion only when:

- every included paragraph has been reviewed in source order and section totals reconcile;
- the title, references, metadata, citations, labels, equations, numbers, units, and cross-references are preserved;
- the final ordered protected-object comparison by type and literal value has no mismatch;
- terminology and professional names are consistent within polishable scope;
- unresolved author decisions appear in `author-checklist.md`;
- clean and comparison outputs contain the same final polished prose;
- final DOCX files pass the selected Word/WPS route, or final LaTeX projects compile and their PDFs pass visual inspection;
- `polishing-status.md` accurately describes outputs, checks, failures, fallbacks, and remaining limitations.

If a gate fails, repair the smallest affected scope and preserve all accepted work. Do not reset coverage, repeat unaffected polishing, or build a large diagnostic framework unless the evidence proves a manuscript-wide fault.
