/**
 * Safe admin question-import preparation.
 *
 * This module only parses and validates a file. It never writes to Supabase
 * and never publishes questions. The admin review screen must approve rows
 * before a separate authenticated insert is attempted.
 */

export type QuestionImportRow = {
  subject_id: string;
  topic_id: string | null;
  question_text: string;
  options: [string, string, string, string];
  correct_option: number;
  explanation: string;
  exam_type: "UTME" | "POST_UTME" | "PRACTICE";
  exam_year: number | null;
  source_label: string;
  published: false;
};

export type QuestionImportIssue = {
  row: number;
  field: string;
  message: string;
};

export type QuestionImportPreview = {
  rows: QuestionImportRow[];
  issues: QuestionImportIssue[];
  duplicates: number[];
};

const clean = (value: unknown) => String(value ?? "").trim();
const normalise = (value: string) =>
  value.toLocaleLowerCase().replace(/\s+/g, " ").replace(/[^\p{L}\p{N} ]/gu, "");

function parseCsv(source: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field.length === 0) {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      row.push(field);
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (quoted) throw new Error("CSV contains an unclosed quoted field.");
  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  return rows;
}

function toRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function correctIndex(value: unknown): number {
  const raw = clean(value).toUpperCase();
  if (["A", "B", "C", "D"].includes(raw)) return raw.charCodeAt(0) - 65;
  return Number(raw);
}

/**
 * Accepts CSV text or a JSON array. subject_id must be an existing Supabase
 * subject UUID; topic_id is optional and must belong to that subject.
 */
export function prepareQuestionImport(
  source: string,
  format: "csv" | "json",
  existingQuestionTexts: string[] = [],
): QuestionImportPreview {
  let records: Record<string, unknown>[];

  if (format === "json") {
    const parsed: unknown = JSON.parse(source);
    if (!Array.isArray(parsed)) throw new Error("JSON import must be an array of question objects.");
    records = parsed.map(toRecord);
  } else {
    const matrix = parseCsv(source);
    if (matrix.length < 2) throw new Error("CSV needs a header row and at least one question row.");
    const headers = matrix[0].map((header) => clean(header).toLowerCase());
    records = matrix.slice(1).map((cells) =>
      Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ""])),
    );
  }

  const issues: QuestionImportIssue[] = [];
  const rows: QuestionImportRow[] = [];
  const seen = new Set(existingQuestionTexts.map(normalise).filter(Boolean));
  const duplicates: number[] = [];

  records.forEach((record, index) => {
    const rowNumber = index + 2;
    const optionsValue = record.options;
    const options = Array.isArray(optionsValue)
      ? optionsValue.map(clean)
      : ["a", "b", "c", "d"].map((key) => clean(record[`option_${key}`])) as string[];
    const question_text = clean(record.question_text);
    const subject_id = clean(record.subject_id);
    const correct_option = correctIndex(record.correct_option);
    const examTypeRaw = clean(record.exam_type || "UTME").toUpperCase();
    const exam_type = (["UTME", "POST_UTME", "PRACTICE"].includes(examTypeRaw)
      ? examTypeRaw
      : "INVALID") as QuestionImportRow["exam_type"] | "INVALID";
    const examYearRaw = clean(record.exam_year);
    const exam_year = examYearRaw ? Number(examYearRaw) : null;
    const source_label = clean(record.source_label);

    const issue = (field: string, message: string) => issues.push({ row: rowNumber, field, message });
    if (!subject_id) issue("subject_id", "Choose a subject before importing.");
    if (!question_text) issue("question_text", "Question text is required.");
    if (options.length !== 4 || options.some((option) => !option)) {
      issue("options", "Exactly four non-empty options (A–D) are required.");
    }
    if (!Number.isInteger(correct_option) || correct_option < 0 || correct_option > 3) {
      issue("correct_option", "Correct answer must be A, B, C, D or an index from 0 to 3.");
    }
    if (exam_type === "INVALID") issue("exam_type", "Use UTME, POST_UTME or PRACTICE.");
    if (exam_year !== null && (!Number.isInteger(exam_year) || exam_year < 1980 || exam_year > new Date().getFullYear())) {
      issue("exam_year", "Enter a valid year or leave it blank.");
    }
    if (!source_label) issue("source_label", "Record the source or label this as original practice material.");

    const key = normalise(question_text);
    if (key && seen.has(key)) duplicates.push(rowNumber);
    if (key) seen.add(key);

    if (
      subject_id && question_text && options.length === 4 && options.every(Boolean) &&
      Number.isInteger(correct_option) && correct_option >= 0 && correct_option <= 3 &&
      exam_type !== "INVALID" &&
      (exam_year === null || (Number.isInteger(exam_year) && exam_year >= 1980 && exam_year <= new Date().getFullYear())) &&
      source_label
    ) {
      rows.push({
        subject_id,
        topic_id: clean(record.topic_id) || null,
        question_text,
        options: options as QuestionImportRow["options"],
        correct_option,
        explanation: clean(record.explanation),
        exam_type,
        exam_year,
        source_label,
        published: false,
      });
    }
  });

  return { rows, issues, duplicates };
}
