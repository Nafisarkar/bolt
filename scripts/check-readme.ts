/**
 * Structural checks for generated READMEs: balanced code fences, headings
 * separated by blank lines and unique at each level, non-empty sections, table
 * row widths, table/list spacing, and no trailing whitespace.
 *
 *   bun scripts/check-readme.ts <dir-with-template-subdirs>...
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export interface MarkdownProblem {
  line: number;
  message: string;
}

function markdownCellCount(row: string): number {
  const cells: string[] = [];
  let cell = "";
  let codeTicks = 0;

  for (let index = 0; index < row.length; index++) {
    const char = row[index];
    if (char === "\\") {
      cell += char + (row[index + 1] ?? "");
      index++;
      continue;
    }
    if (char === "`") {
      let end = index + 1;
      while (row[end] === "`") end++;
      const ticks = end - index;
      codeTicks = codeTicks === 0 ? ticks : codeTicks === ticks ? 0 : codeTicks;
      cell += row.slice(index, end);
      index = end - 1;
      continue;
    }
    if (char === "|" && codeTicks === 0) {
      cells.push(cell);
      cell = "";
    } else {
      cell += char;
    }
  }
  cells.push(cell);

  if (row.trimStart().startsWith("|") && cells[0].trim() === "") cells.shift();
  if (row.trimEnd().endsWith("|") && cells.at(-1)?.trim() === "") cells.pop();
  return cells.length;
}

/**
 * A table is only a table when the second row is a delimiter row (`| --- |`).
 * Without it Markdown renders the rows as paragraphs, so it is worth a problem.
 */
function isTableDelimiterRow(row: string): boolean {
  const trimmed = row.trim();
  if (!trimmed.startsWith("|")) return false;
  const cells = trimmed.replace(/^\|/, "").replace(/\|$/, "").split("|");
  return cells.every((cell) => /^\s*:?-+:?\s*$/.test(cell));
}

export function validateMarkdown(text: string): MarkdownProblem[] {
  // Split on CRLF too: a lone "\n" split leaves the "\r" behind and every line
  // would be reported as trailing whitespace.
  const lines = text.split(/\r?\n/);
  const problems: MarkdownProblem[] = [];
  let inFence = false;
  let fenceStart = 0;
  let tableHeaderCells: number | null = null;
  let tableHeaderLine = 0;
  let tableDelimiterChecked = false;
  const headings = new Map<string, number>();

  const add = (line: number, message: string) => problems.push({ line: line + 1, message });

  lines.forEach((line, index) => {
    if (/^```/.test(line.trim())) {
      if (!inFence) fenceStart = index;
      inFence = !inFence;
      tableHeaderCells = null;
      tableDelimiterChecked = false;
      return;
    }
    if (inFence) return;

    if (/^\|/.test(line)) {
      const cellCount = markdownCellCount(line);
      if (tableHeaderCells === null) {
        tableHeaderCells = cellCount;
        tableHeaderLine = index;
        tableDelimiterChecked = false;
      } else if (!tableDelimiterChecked) {
        tableDelimiterChecked = true;
        if (!isTableDelimiterRow(line)) {
          add(
            index,
            `table header at line ${tableHeaderLine + 1} has no delimiter row (| --- |); rows render as paragraphs`,
          );
        } else if (cellCount !== tableHeaderCells) {
          add(index, `table delimiter row has ${cellCount} cells; expected ${tableHeaderCells}`);
        }
      } else if (cellCount !== tableHeaderCells) {
        add(index, `table row has ${cellCount} cells; expected ${tableHeaderCells}`);
      }
    } else {
      tableHeaderCells = null;
      tableDelimiterChecked = false;
    }

    if (/^#{1,6}\s/.test(line)) {
      const level = (line.match(/^#+/) ?? [""])[0].length;
      const headingText = line
        .replace(/^#{1,6}\s+/, "")
        .replace(/\s+#+\s*$/, "")
        .trim()
        .replace(/\s+/g, " ")
        .toLocaleLowerCase();
      const headingKey = `${level}:${headingText}`;
      const firstHeadingLine = headings.get(headingKey);
      if (firstHeadingLine !== undefined) {
        add(
          index,
          `duplicate level-${level} heading (first at line ${firstHeadingLine + 1}): ${headingText}`,
        );
      } else {
        headings.set(headingKey, index);
      }

      const previous = lines[index - 1] ?? "";
      const next = lines[index + 1] ?? "";
      if (index > 0 && previous.trim() !== "") {
        add(index, `heading not preceded by blank line: ${line}`);
      }
      if (next.trim() !== "") {
        add(index, `heading not followed by blank line: ${line}`);
      } else {
        const after = lines[index + 2] ?? "";
        const afterLevel = (/^#+/.exec(after.trim()) ?? [""])[0].length;
        const deeperHeading = afterLevel > level;
        if (after.trim() === "" || (/^#{1,6}\s/.test(after) && !deeperHeading)) {
          add(index, `empty section: ${line}`);
        }
      }
    }

    if (/^\|/.test(line)) {
      const previous = lines[index - 1] ?? "";
      const next = lines[index + 1] ?? "";
      if (previous.trim() !== "" && !/^\|/.test(previous)) {
        add(index, "table not preceded by blank line");
      }
      if (next.trim() !== "" && !/^\|/.test(next)) add(index, "table not followed by blank line");
    }

    if (/^[-*]\s|^\d+\.\s/.test(line)) {
      const previous = lines[index - 1] ?? "";
      const continuesList = /^[-*]\s|^\d+\.\s/.test(previous) || /^\s{2,}/.test(previous);
      if (previous.trim() !== "" && !continuesList) {
        add(index, `list not preceded by blank line: ${line.slice(0, 40)}`);
      }
    }

    if (/\s+$/.test(line)) add(index, "trailing whitespace");
  });

  if (inFence) add(fenceStart, "unclosed code fence");
  return problems;
}

if (import.meta.main) {
  const roots = process.argv.slice(2);
  let errors = 0;

  for (const root of roots) {
    for (const entry of await readdir(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const file = join(root, entry.name, "README.md");
      const text = await readFile(file, "utf8").catch(() => null);
      if (text === null) continue;
      const problems = validateMarkdown(text);
      if (problems.length === 0) continue;
      errors += problems.length;
      console.log(`\n${file}`);
      for (const problem of problems) console.log(`  line ${problem.line}: ${problem.message}`);
    }
  }

  console.log(errors === 0 ? "\nmarkdown ok" : `\n${errors} problem(s)`);
  process.exit(errors === 0 ? 0 : 1);
}
