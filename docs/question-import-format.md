# Admin question import format

The first import step is a **preview only**. Parsed rows must be checked by an administrator before any database insert. The parser in `src/lib/question-import.ts` does not call Supabase and always marks prepared rows as unpublished.

## CSV columns

Use these exact header names:

`subject_id,topic_id,question_text,option_a,option_b,option_c,option_d,correct_option,explanation,exam_type,exam_year,source_label`

- `subject_id`: UUID of an existing subject in the database.
- `topic_id`: optional UUID of a topic belonging to that subject.
- `question_text`: the original or properly licensed question text.
- `option_a` through `option_d`: exactly four non-empty choices.
- `correct_option`: A, B, C, D, or zero-based index 0, 1, 2, 3.
- `explanation`: optional explanation.
- `exam_type`: UTME, POST_UTME, or PRACTICE.
- `exam_year`: optional year; leave blank for general practice.
- `source_label`: required provenance, e.g. `Original FuturePath practice` or the licensed source and permission reference.

Quote CSV fields containing commas, quotation marks or line breaks. In quoted fields, represent a quotation mark as two quotation marks.

## JSON alternative

JSON must be an array of objects using the same field names. The four options can alternatively be supplied as an `options` array of four strings.

## Review requirements before publishing

1. Resolve every subject and optional topic against the database; verify that the topic belongs to the selected subject.
2. Correct all validation issues and duplicate warnings.
3. Check the answer key and explanation manually.
4. Confirm source rights and metadata. Do not import entire third-party past-question collections without permission.
5. Keep new rows unpublished until the administrator explicitly approves them.

The parser is a preparation utility, not a finished admin screen or an upload endpoint. It intentionally performs no database writes.
