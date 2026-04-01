/**
 * jsontoschema core conversion engine
 *
 * Converts a JSON value into a simplified, human-readable schema string.
 * The output is JSON-shaped with types replacing values.
 */

export interface ConvertOptions {
  /** Show observed literal values alongside types (e.g. "bmw" | "mercedes" | string) */
  includeExamples?: boolean;
  /** Number of spaces for indentation */
  indent?: number;
}

const DEFAULT_OPTIONS: Required<ConvertOptions> = {
  includeExamples: false,
  indent: 2,
};

/** Any valid JSON value */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

function typeOf(value: JsonValue): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

interface FieldInfo {
  types: Set<string>;
  values: JsonValue[];
  count: number;
  objectItems: Record<string, JsonValue>[];
  arrayItems: JsonValue[][];
}

function mergeArrayItems(items: Record<string, JsonValue>[]): {
  fields: Map<string, FieldInfo>;
  totalItems: number;
} {
  const fields = new Map<string, FieldInfo>();
  const totalItems = items.length;

  for (const item of items) {
    for (const [key, value] of Object.entries(item)) {
      if (!fields.has(key)) {
        fields.set(key, {
          types: new Set(),
          values: [],
          count: 0,
          objectItems: [],
          arrayItems: [],
        });
      }
      const info = fields.get(key)!;
      info.types.add(typeOf(value));
      info.values.push(value);
      info.count++;

      if (typeof value === "object" && value !== null && !Array.isArray(value)) {
        info.objectItems.push(value as Record<string, JsonValue>);
      }
      if (Array.isArray(value)) {
        info.arrayItems.push(value);
      }
    }
  }

  return { fields, totalItems };
}

function formatType(
  types: Set<string>,
  values: JsonValue[],
  includeExamples: boolean
): string {
  const primitiveTypes = new Set<string>();
  const exampleValues = new Map<string, Set<string>>();

  for (let i = 0; i < values.length; i++) {
    const value = values[i];
    const t = typeOf(value);

    if (t === "object" || t === "array") continue;

    primitiveTypes.add(t);

    if (includeExamples && t !== "boolean" && value !== null) {
      if (!exampleValues.has(t)) {
        exampleValues.set(t, new Set());
      }
      const formatted = typeof value === "string" ? `"${value}"` : String(value);
      exampleValues.get(t)!.add(formatted);
    }
  }

  if (includeExamples && exampleValues.size > 0) {
    const parts: string[] = [];

    for (const [typeName, examples] of exampleValues) {
      const exampleArr = Array.from(examples);
      const shown = exampleArr.slice(0, 5);
      parts.push(...shown);
      parts.push(typeName);
    }

    for (const t of primitiveTypes) {
      if (!exampleValues.has(t)) {
        parts.push(t);
      }
    }

    if (types.has("null") && !primitiveTypes.has("null")) {
      parts.push("null");
    }

    return parts.join(" | ");
  }

  const typeList = Array.from(primitiveTypes);
  if (types.has("null") && !primitiveTypes.has("null")) {
    typeList.push("null");
  }
  return typeList.join(" | ");
}

function convertValue(
  value: JsonValue,
  options: Required<ConvertOptions>,
  depth: number
): string {
  if (value === null) return "null";
  if (typeof value === "boolean") return "boolean";

  if (typeof value === "string") {
    if (options.includeExamples) return `"${value}" | string`;
    return "string";
  }

  if (typeof value === "number") {
    if (options.includeExamples) return `${value} | number`;
    return "number";
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";

    const allPrimitive = value.every(
      (item) => typeof item !== "object" || item === null
    );

    if (allPrimitive) {
      const types = new Set<string>();
      for (const item of value) {
        types.add(typeOf(item));
      }

      if (types.size === 1 && !options.includeExamples) {
        return `${Array.from(types)[0]}[]`;
      }

      const formatted = formatType(types, value, options.includeExamples);
      if (formatted.includes("|")) {
        return `(${formatted})[]`;
      }
      return `${formatted}[]`;
    }

    const allArrays = value.every((item) => Array.isArray(item));
    if (allArrays) {
      const allInner = (value as JsonValue[][]).flat();
      if (allInner.length === 0) return "[[]]";

      const representative = [allInner[0]];
      const innerStr = convertValue(representative, options, depth);
      return `[${innerStr}]`;
    }

    const objectItems = value.filter(
      (item): item is Record<string, JsonValue> =>
        typeof item === "object" && item !== null && !Array.isArray(item)
    );

    if (objectItems.length > 0) {
      const merged = mergeArrayItems(objectItems);
      const representative = formatObject(merged.fields, merged.totalItems, options, depth);
      return `[${representative}]`;
    }

    const types = new Set<string>();
    for (const item of value) {
      types.add(typeOf(item));
    }
    const typeList = Array.from(types).join(" | ");
    return `(${typeList})[]`;
  }

  if (typeof value === "object") {
    const obj = value as Record<string, JsonValue>;
    const keys = Object.keys(obj);

    if (keys.length === 0) return "{}";

    const fieldMap = new Map<string, FieldInfo>();
    for (const key of keys) {
      fieldMap.set(key, {
        types: new Set([typeOf(obj[key])]),
        values: [obj[key]],
        count: 1,
        objectItems:
          typeof obj[key] === "object" && obj[key] !== null && !Array.isArray(obj[key])
            ? [obj[key] as Record<string, JsonValue>]
            : [],
        arrayItems: Array.isArray(obj[key]) ? [obj[key] as JsonValue[]] : [],
      });
    }

    return formatObject(fieldMap, 1, options, depth);
  }

  return "unknown";
}

function formatObject(
  fields: Map<string, FieldInfo>,
  totalItems: number,
  options: Required<ConvertOptions>,
  depth: number
): string {
  const padInner = " ".repeat(options.indent * (depth + 1));
  const padClose = " ".repeat(options.indent * depth);

  const required: [string, FieldInfo][] = [];
  const optional: [string, FieldInfo][] = [];

  for (const [key, info] of fields) {
    if (info.count < totalItems) {
      optional.push([key, info]);
    } else {
      required.push([key, info]);
    }
  }

  const sortedFields = [...required, ...optional];
  const lines: string[] = [];

  for (const [key, info] of sortedFields) {
    const isOptional = info.count < totalItems;
    const keyStr = isOptional ? `${key}?` : key;

    let valueStr: string;

    if (info.objectItems.length > 0 && info.types.has("object")) {
      if (info.objectItems.length === 1) {
        valueStr = convertValue(info.objectItems[0], options, depth + 1);
      } else {
        const merged = mergeArrayItems(info.objectItems);
        valueStr = formatObject(merged.fields, merged.totalItems, options, depth + 1);
      }
      const otherTypes = new Set(info.types);
      otherTypes.delete("object");
      if (otherTypes.size > 0) {
        valueStr = `${valueStr} | ${Array.from(otherTypes).join(" | ")}`;
      }
    } else if (info.arrayItems.length > 0 && info.types.has("array")) {
      const allItems = info.arrayItems.flat();
      if (allItems.length === 0) {
        valueStr = "[]";
      } else {
        valueStr = convertValue(allItems, options, depth + 1);
      }
      const otherTypes = new Set(info.types);
      otherTypes.delete("array");
      if (otherTypes.size > 0) {
        valueStr = `${valueStr} | ${Array.from(otherTypes).join(" | ")}`;
      }
    } else {
      valueStr = formatType(info.types, info.values, options.includeExamples);
    }

    lines.push(`${padInner}${keyStr}: ${valueStr}`);
  }

  return `{\n${lines.join(",\n")}\n${padClose}}`;
}

/**
 * Convert a parsed JSON value to a schema string.
 *
 * @example
 * ```ts
 * import { convert } from "jsontoschema";
 *
 * const schema = convert({ name: "Alice", age: 30 });
 * // {
 * //   name: string,
 * //   age: number
 * // }
 * ```
 */
export function convert(input: JsonValue, options?: ConvertOptions): string {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  return convertValue(input, opts, 0);
}

/**
 * Parse a JSON string and convert to schema.
 *
 * @example
 * ```ts
 * import { convertFromString } from "jsontoschema";
 *
 * const result = convertFromString('{"id": 1, "name": "Alice"}');
 * if (result.success) {
 *   console.log(result.schema);
 * }
 * ```
 */
export function convertFromString(
  jsonString: string,
  options?: ConvertOptions
): { success: true; schema: string } | { success: false; error: string } {
  try {
    const parsed = JSON.parse(jsonString);
    return { success: true, schema: convert(parsed, options) };
  } catch (e) {
    return {
      success: false,
      error: e instanceof Error ? e.message : "Invalid JSON",
    };
  }
}

/**
 * Rough token count estimate (~4 chars per token).
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
