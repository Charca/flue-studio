export interface FieldSpec {
  key: string;
  type: 'string' | 'number' | 'boolean';
  required: boolean;
}

const PRIMITIVES = new Set(['string', 'number', 'boolean', 'integer']);

export function schemaToFields(schema: Record<string, unknown> | null): FieldSpec[] | null {
  if (!schema || schema.type !== 'object') return null;
  const properties = schema.properties as Record<string, { type?: unknown }> | undefined;
  if (!properties) return null;
  const required = new Set((schema.required as string[] | undefined) ?? []);
  const fields: FieldSpec[] = [];
  for (const [key, prop] of Object.entries(properties)) {
    if (typeof prop.type !== 'string' || !PRIMITIVES.has(prop.type)) return null;
    const fieldType: FieldSpec['type'] = prop.type === 'integer' ? 'number' : (prop.type as FieldSpec['type']);
    fields.push({ key, type: fieldType, required: required.has(key) });
  }
  return fields;
}

export function buildInput(fields: FieldSpec[], values: Record<string, string | boolean>): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  for (const field of fields) {
    const raw = values[field.key];
    if (field.type === 'boolean') {
      input[field.key] = raw === true;
    } else if (typeof raw === 'string' && raw !== '') {
      input[field.key] = field.type === 'number' ? Number(raw) : raw;
    }
  }
  return input;
}
