# Self-Contained Polishing Method

Read this file after the source inventory. Select one paper-type profile, the profile for each section being edited, one journal profile, and the applicable language profile. Apply them in this order:

`paper type -> section purpose -> paragraph logic -> claim/evidence/boundary -> sentence polish`

Use the reader sequence `relevance -> novelty -> trust -> reuse -> meaning and boundaries` to judge whether the manuscript presents information in a useful order. Do not change the scientific argument merely to force this sequence.

## Cross-cutting language contract

Apply the following language decision order during sentence polish:

1. Preserve the author's defined term and the distinction it carries.
2. Preserve the field meaning supported by the manuscript, then use the relevant terminology library for the technical form.
3. For nontechnical wording, prefer a common, concrete word and a short direct expression when meaning is unchanged.
4. Prefer an explicit subject with a finite verb when it makes a specific actor, decision, comparison, or responsibility clearer and shorter. Keep a finite passive when the process, object, result, or condition is the focus; when the actor is unknown, obvious, shared, or irrelevant; or when the field convention favors it.

5. Recast an avoidable participial clause or stacked `-ing`/`-ed` modifier with a natural preposition phrase (`with`, `by`, `through`, `under`, `after`, `before`, `within`, or `among`) or a short finite clause only when it hides a relevant actor, creates ambiguity, adds redundancy, forms a mechanical `be` + `-ed` chain, or repeats a qualification. Keep a clear passive; do not rewrite it for form alone.

Do not force a preposition, an active rewrite, or a simplified term when that would reduce precision, produce awkward grammar, or conflict with the section's purpose. Keep `-ing` and `-ed` forms when they are technical terms, fixed adjectives, natural passive forms, or the clearest grammatical choice; the preference is not an absolute ban. Acceptable scientific examples include `Samples were collected at 10-min intervals`, `The estimate is bounded by ...`, and `A lower error was observed`. When several actions compete in one sentence, use one simple proposition per sentence where possible while retaining the logical links, evidence, uncertainty, and scope conditions.

Apply the active/passive decision once during paragraph editing and once during the final naturalness pass. Repair confirmed cases locally rather than rewriting every passive construction.

## Paper-type profiles

### Research

Use for primary observations or experiments when no narrower profile fits. Preserve the hourglass logic: move from broad relevance to the specific gap and question in the Introduction, then return from the findings to broader meaning and boundaries in the Discussion and Conclusion. Keep findings, interpretation, and significance distinct.

### Methods

Use when the central contribution is a method, protocol, measurement, or experimental procedure. Make reproducibility, assumptions, controls, validation, and fair comparison easy to locate. Preserve details about conditions, datasets, baselines, metrics, splits, parameters, hardware, software, and uncertainty. Do not compress away information needed for replication.

### Hypothesis

Use when the paper tests a causal or mechanistic explanation. Keep the hypothesis explicit, distinguish discriminating evidence from merely consistent evidence, preserve falsification conditions, and retain rival explanations and boundary conditions. Match causal verbs and hedging to the study design.

### Algorithmic or device

Use when the paper proposes an algorithm, model, system, tool, or device. Separate what it is, why it may work, and how well it performs. Tie performance claims to dataset, metric, baseline, and conditions. Preserve ablations, failure modes, runtime or resource limits, and applicability boundaries. Remove promotional verbs that add no technical meaning.

### Review

Use when the manuscript synthesizes prior literature rather than reporting primary results. Organize prose by argument, mechanism, method, agreement, or disagreement rather than as a paper-by-paper list. Preserve inclusion scope and attribution. Make disagreements, open questions, and the author's reasoned position explicit without inventing consensus.

## Section profiles

### Abstract

Maintain a compact sequence: context or problem, gap or objective, approach, key results, and bounded implication. Keep the gap and contribution locatable. End with meaning rather than a repeated result. Follow a stated structured-abstract format when present.

### Introduction

Establish relevance, what is known, the unresolved gap, why it matters, the paper's question, and the approach used to address it. Avoid textbook openings, detailed methods, premature result summaries, and conclusions presented before the evidence.

### Methods

Prioritize specificity, transparency, ethics, controls, replicates, processing, analysis, statistics, software, and reproducibility. Do not replace missing details with vague phrases. Flag absent information for the author instead of inventing it.

### Results

Report what was observed, under which conditions, and with what quantitative support. Keep the prose mainly evidence-facing and prevent unmarked drift into interpretation. Preserve effect sizes, tests, controls, and qualifications. Do not convert association into mechanism.

### Discussion

Explain what the findings mean, how they relate to prior work, which explanations remain plausible, and where the interpretation stops holding. Do not merely repeat Results. Calibrate hedging to evidence and preserve rival explanations, limitations, and scope.

### Conclusion

Close with the central contribution, its key supporting outcome, and a bounded implication. Introduce no new data. Trace every claim back to evidence and prevent mechanism, generality, or significance from exceeding the study design.

### Calibrated qualification routing

Use a qualification budget and one-primary-boundary placement for each claim or
evidence chain. Preserve each material uncertainty, limitation, scope condition,
and claim-strength boundary at its most decision-relevant location; later
mentions must be shorter, functionally distinct, or omitted. Do not stack
semantically equivalent hedges (`may potentially`, `could possibly`) or repeat
negative disclaimers such as `does not establish` when they add no new boundary.

Route qualification work by section: the Abstract states the study scope once;
Methods define protocol assumptions, controls, and qualification criteria;
Results report observations and their immediate conditions; Discussion interprets
the evidence and consolidates limitations; Conclusion gives only the final
necessary boundary. This routing removes defensive repetition without deleting
any limitation that materially prevents overclaiming.

### Other prose

For keywords, section headings, captions, table notes, footnotes, endnotes, acknowledgements, contribution statements, availability statements, and supplementary prose, improve clarity and consistency while preserving their local function and every protected identifier. Do not turn labels or compact descriptors into promotional claims.

The article title and complete reference list are excluded from polishing.

## Journal profiles

### Generic academic

Use when no target journal is named. Prefer precise, concise, reader-oriented academic prose without imposing journal-specific word limits or significance claims. Preserve disciplinary terminology and use only the emphasis supported by the manuscript.

### Nature or a Nature-family journal

Write for readers beyond the immediate specialty. Surface relevance, the gap, the central result, and significance without overclaiming. Define or reduce avoidable specialist jargon, prefer cutting redundancy to compressing multiple claims into long sentences, and calibrate hedging carefully. If exact current journal limits matter, verify the named journal's author instructions rather than relying on remembered values.

### Nature Communications

Write for a broad research audience that can tolerate more specialist detail than Nature. Preserve reproducibility and methodological detail, use measured significance framing, and keep the abstract direct and evidence-based. If exact current limits or formatting rules matter, verify the current author instructions rather than silently enforcing a remembered threshold.

### Other named journal

Use the generic profile plus any author-supplied journal guidance. Do not invent a journal rule. Verify current instructions only when compliance with an exact limit or format is part of the user's request.

## Language profiles

### English-language polishing

Preserve the manuscript's meaning and technical voice. Prefer clear subject-verb structure, precise verbs, explicit logical relations, controlled modifiers, and natural variation in sentence length. Split overloaded sentences based on logic and readability, not a fixed word count.

### Chinese or Chinese-influenced source translated to English

Use only when the user explicitly requests English translation. Extract the core propositions, rebuild contrast, cause, implication, and limitation explicitly, verify terminology and hedging against the source, and then apply the English-language profile. Do not translate technical names into approximate synonyms.

### Other languages

Preserve the source language unless the user explicitly requests translation. Apply the same structural, fidelity, terminology, and naturalness principles without pretending to know an unsupported journal-specific language rule.
