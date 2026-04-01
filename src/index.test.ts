import { convert, convertFromString, estimateTokens } from "./index";
import { strict as assert } from "node:assert";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.error(`  ✗ ${name}`);
    console.error(`    ${err instanceof Error ? err.message : err}`);
  }
}

console.log("\njsontoschema tests\n");

// --- Primitives ---

test("string value", () => {
  assert.equal(convert("hello"), "string");
});

test("number value", () => {
  assert.equal(convert(42), "number");
});

test("boolean value", () => {
  assert.equal(convert(true), "boolean");
});

test("null value", () => {
  assert.equal(convert(null), "null");
});

// --- Include examples ---

test("string with examples", () => {
  assert.equal(convert("hello", { includeExamples: true }), '"hello" | string');
});

test("number with examples", () => {
  assert.equal(convert(42, { includeExamples: true }), "42 | number");
});

test("boolean with examples stays boolean", () => {
  assert.equal(convert(true, { includeExamples: true }), "boolean");
});

// --- Simple objects ---

test("flat object", () => {
  const result = convert({ name: "Alice", age: 30 });
  assert.ok(result.includes("name: string"));
  assert.ok(result.includes("age: number"));
});

test("empty object", () => {
  assert.equal(convert({}), "{}");
});

// --- Arrays ---

test("empty array", () => {
  assert.equal(convert([]), "[]");
});

test("number array", () => {
  assert.equal(convert([1, 2, 3]), "number[]");
});

test("string array", () => {
  assert.equal(convert(["a", "b"]), "string[]");
});

test("mixed primitive array", () => {
  const result = convert([1, "two", true]);
  assert.ok(result.includes("number"));
  assert.ok(result.includes("string"));
  assert.ok(result.includes("boolean"));
  assert.ok(result.includes("[]"));
});

test("array of objects merges fields", () => {
  const input = [
    { id: 1, name: "Alice" },
    { id: 2, name: "Bob", email: "bob@test.com" },
  ];
  const result = convert(input);
  assert.ok(result.includes("id: number"));
  assert.ok(result.includes("name: string"));
  assert.ok(result.includes("email?: string"), "email should be optional");
});

// --- Nested ---

test("nested object", () => {
  const result = convert({
    user: { name: "Alice", address: { city: "NYC" } },
  });
  assert.ok(result.includes("user:"));
  assert.ok(result.includes("name: string"));
  assert.ok(result.includes("address:"));
  assert.ok(result.includes("city: string"));
});

test("array of arrays", () => {
  const result = convert([[1, 2], [3, 4]]);
  assert.ok(result.includes("number[]"));
});

// --- Optional fields ---

test("optional fields come from merged arrays", () => {
  const input = [
    { id: 1 },
    { id: 2, extra: "yes" },
  ];
  const result = convert(input);
  assert.ok(result.includes("id: number"));
  assert.ok(result.includes("extra?: string"));
});

// --- Union types ---

test("field with mixed types", () => {
  const input = [
    { value: 42 },
    { value: "hello" },
  ];
  const result = convert(input);
  assert.ok(
    result.includes("number") && result.includes("string"),
    "should show both types"
  );
});

test("nullable field", () => {
  const input = [
    { name: "Alice" },
    { name: null },
  ];
  const result = convert(input);
  assert.ok(result.includes("string"));
  assert.ok(result.includes("null"));
});

// --- Indent option ---

test("custom indent", () => {
  const result = convert({ a: 1 }, { indent: 4 });
  assert.ok(result.includes("    a: number"), "should use 4-space indent");
});

// --- convertFromString ---

test("convertFromString with valid JSON", () => {
  const result = convertFromString('{"x": 1}');
  assert.equal(result.success, true);
  if (result.success) {
    assert.ok(result.schema.includes("x: number"));
  }
});

test("convertFromString with invalid JSON", () => {
  const result = convertFromString("not json");
  assert.equal(result.success, false);
  if (!result.success) {
    assert.ok(result.error.length > 0);
  }
});

// --- estimateTokens ---

test("estimateTokens returns a number", () => {
  const tokens = estimateTokens("hello world");
  assert.equal(typeof tokens, "number");
  assert.ok(tokens > 0);
});

test("estimateTokens roughly 4 chars per token", () => {
  const text = "a".repeat(100);
  assert.equal(estimateTokens(text), 25);
});

// --- Edge cases ---

test("deeply nested object", () => {
  const input = { a: { b: { c: { d: { e: "deep" } } } } };
  const result = convert(input);
  assert.ok(result.includes("e: string"));
});

test("array with null items", () => {
  const result = convert([null, null]);
  assert.equal(result, "null[]");
});

test("object with all value types", () => {
  const input = {
    s: "text",
    n: 42,
    b: true,
    nil: null,
    arr: [1, 2],
    obj: { nested: true },
  };
  const result = convert(input);
  assert.ok(result.includes("s: string"));
  assert.ok(result.includes("n: number"));
  assert.ok(result.includes("b: boolean"));
  assert.ok(result.includes("nil: null"));
  assert.ok(result.includes("arr: number[]"));
  assert.ok(result.includes("nested: boolean"));
});

// --- Summary ---

console.log(`\n${passed} passed, ${failed} failed\n`);

if (failed > 0) {
  process.exit(1);
}
