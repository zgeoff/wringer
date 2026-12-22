import { z } from 'zod';

const memberSchema = z.record(z.string(), z.number());
const enumSchema = z.object({ values: memberSchema });
const fieldSchema = z.object({ offset: z.number() });
const structSchema = z.object({ size: z.number(), fields: z.record(z.string(), fieldSchema) });
const usizeSchema = z.union([z.literal(4), z.literal(8)]);

const layoutSchema = z.object({
  abi: z.object({ usize_size: usizeSchema }),
  types: z.record(z.string(), z.unknown()),
});

export interface GhosttyLayout {
  readonly usizeSize: 4 | 8;

  // The value of one member of an enum the library describes, such as `GhosttyKey` and `ENTER`.
  readonly enumValue: (enumName: string, member: string) => number;

  // The size of a struct the library describes, and the offset of one of its fields, in bytes.
  readonly structSize: (structName: string) => number;
  readonly fieldOffset: (structName: string, field: string) => number;
}

// The library describes its own ABI as JSON, so the binding reads each enum value, each struct
// layout and the size of `usize` from it and hard-codes none.
export function parseGhosttyLayout(json: string): GhosttyLayout {
  const parsed: unknown = JSON.parse(json);
  const layout = layoutSchema.parse(parsed);

  return {
    usizeSize: layout.abi.usize_size,
    enumValue: (enumName, member) => {
      const described = enumSchema.parse(layout.types[enumName]);
      const members = described.values;
      const value = members[member];

      if (value === undefined) {
        throw new Error(`The library's ${enumName} has no member ${member}.`);
      }

      return value;
    },
    structSize: (structName) => structSchema.parse(layout.types[structName]).size,
    fieldOffset: (structName, field) => {
      const offset = structSchema.parse(layout.types[structName]).fields[field]?.offset;

      if (offset === undefined) {
        throw new Error(`The library's ${structName} has no field ${field}.`);
      }

      return offset;
    },
  };
}
