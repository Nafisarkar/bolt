/**
 * Structural checks for generated READMEs: code fences balanced, headings
 * surrounded by blank lines, sections not empty, tables/lists separated from
 * surrounding text, no trailing whitespace.
 *
 *   bun scripts/check-readme.ts <dir-with-template-subdirs>...
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export interface MarkdownProblem {
  line: number;
  message: string;
}

export function validateMarkdown(text: string): MarkdownProblem[] {
  const lines = text.split("\n");
  const problems: MarkdownProblem[] = [];
  let inFence = false;
  let fenceStart = 0;

  const add = (line: number, message: string) => problems.push({ line: line + 1, message });

  lines.forEach((line, index) => {
    if (/^```/.test(line.trim())) {
      if (!inFence) fenceStart = index;
      inFence = !inFence;
      return;
    }
    if (inFence) return;

    if (/^#{1,6}\s/.test(line)) {
      const previous = lines[index - 1] ?? "";
      const next = lines[index + 1] ?? "";
      if (index > 0 && previous.trim() !== "") {
        add(index, `heading not preceded by blank line: ${line}`);
      }
      if (next.trim() !== "") {
        add(index, `heading not followed by blank line: ${line}`);
      } else {
        const after = lines[index + 2] ?? "";
        const level = (line.match(/^#+/) ?? [""])[0].length;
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
