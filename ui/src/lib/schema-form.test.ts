import { describe, expect, it } from 'vitest';
import { buildInput, schemaToFields } from './schema-form.ts';

describe('schemaToFields', () => {
  it('maps a flat object schema to fields', () => {
    expect(
      schemaToFields({
        type: 'object',
        properties: { text: { type: 'string' }, times: { type: 'number' }, loud: { type: 'boolean' } },
        required: ['text'],
      }),
    ).toEqual([
      { key: 'text', type: 'string', required: true },
      { key: 'times', type: 'number', required: false },
      { key: 'loud', type: 'boolean', required: false },
    ]);
  });

  it('maps integer type to number field', () => {
    expect(
      schemaToFields({
        type: 'object',
        properties: { guests: { type: 'integer' } },
        required: ['guests'],
      }),
    ).toEqual([{ key: 'guests', type: 'number', required: true }]);
  });

  it('returns null for null, non-object, or nested schemas', () => {
    expect(schemaToFields(null)).toBeNull();
    expect(schemaToFields({ type: 'string' })).toBeNull();
    expect(
      schemaToFields({ type: 'object', properties: { nested: { type: 'object' } } }),
    ).toBeNull();
  });
});

describe('buildInput', () => {
  it('coerces values by field type and drops empty optionals', () => {
    const fields = schemaToFields({
      type: 'object',
      properties: { text: { type: 'string' }, times: { type: 'number' }, loud: { type: 'boolean' } },
      required: ['text'],
    })!;
    expect(buildInput(fields, { text: 'hi', times: '3', loud: true })).toEqual({ text: 'hi', times: 3, loud: true });
    expect(buildInput(fields, { text: 'hi', times: '', loud: false })).toEqual({ text: 'hi', loud: false });
  });

  it('coerces integer fields as numbers', () => {
    const fields = schemaToFields({
      type: 'object',
      properties: { guests: { type: 'integer' } },
      required: ['guests'],
    })!;
    expect(buildInput(fields, { guests: '4' })).toEqual({ guests: 4 });
  });
});
