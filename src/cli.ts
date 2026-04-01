import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { convertFromString } from "./convert";

const HELP = `
Usage: jsontoschema <file> [options]
       cat file.json | jsontoschema [options]

Convert JSON to a simplified, human-readable schema.

Options:
  --examples     Show observed values alongside types
  --indent <n>   Number of spaces for indentation (default: 2)
  -h, --help     Show this help message
  -v, --version  Show version number

Examples:
  jsontoschema data.json
  jsontoschema data.json --examples
  jsontoschema data.json --indent 4
  cat data.json | jsontoschema
`.trim();

function readVersion(): string {
  try {
    const pkg = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf-8")
    );
    return pkg.version ?? "unknown";
  } catch {
    return "unknown";
  }
}

function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    process.stdin.setEncoding("utf-8");
    process.stdin.on("data", (chunk: string) => { data += chunk; });
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", reject);

    // If stdin is a TTY (no piped input), don't wait forever
    if (process.stdin.isTTY) {
      resolve("");
    }
  });
}

async function main() {
  const args = process.argv.slice(2);

  if (args.includes("-h") || args.includes("--help")) {
    console.log(HELP);
    process.exit(0);
  }

  if (args.includes("-v") || args.includes("--version")) {
    console.log(readVersion());
    process.exit(0);
  }

  const includeExamples = args.includes("--examples");
  let indent = 2;

  const indentIdx = args.indexOf("--indent");
  if (indentIdx !== -1) {
    const val = parseInt(args[indentIdx + 1], 10);
    if (isNaN(val) || val < 0) {
      console.error("Error: --indent requires a non-negative integer");
      process.exit(1);
    }
    indent = val;
  }

  // Find the file argument (first arg that isn't a flag or flag value)
  const flagSet = new Set(["-h", "--help", "-v", "--version", "--examples", "--indent"]);
  let filePath: string | undefined;
  for (let i = 0; i < args.length; i++) {
    if (flagSet.has(args[i])) {
      if (args[i] === "--indent") i++; // skip next arg (the value)
      continue;
    }
    filePath = args[i];
    break;
  }

  let jsonString: string;

  if (filePath) {
    try {
      jsonString = readFileSync(resolve(filePath), "utf-8");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`Error reading file: ${msg}`);
      process.exit(1);
    }
  } else {
    jsonString = await readStdin();
    if (!jsonString.trim()) {
      console.error(HELP);
      process.exit(1);
    }
  }

  const result = convertFromString(jsonString, {
    includeExamples,
    indent,
  });

  if (!result.success) {
    console.error(`Error: ${result.error}`);
    process.exit(1);
  }

  console.log(result.schema);
}

main();
