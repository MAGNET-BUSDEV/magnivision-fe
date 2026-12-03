// Builds a starting settings object from a JSON Schema's `default` values (objects recurse into their properties).
// Used when a use case is attached to a camera: the zones are drawn afterwards in the zone editor.
type Schema = { type?: string | string[]; default?: unknown; properties?: Record<string, Schema>; required?: string[] };

export function schemaDefaults(schema: unknown): Record<string, unknown> {
  const s = schema as Schema | null | undefined;
  if (!s || typeof s !== "object") return {};
  const out: Record<string, unknown> = {};
  for (const [key, prop] of Object.entries(s.properties ?? {})) {
    if (prop.default !== undefined) out[key] = structuredClone(prop.default);
    else if (prop.type === "object" && prop.properties) {
      const nested = schemaDefaults(prop);
      if (Object.keys(nested).length) out[key] = nested;
    }
  }
  return out;
}
