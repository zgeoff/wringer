import type { WasmBridge } from './create-wasm-bridge.ts';

// The text of each column of one screen row. A blank column is a space, and the second column of a
// wide character is empty, so the texts join into the row as the formatter prints it.
export function readGhosttyRow(
  bridge: WasmBridge,
  terminal: number,
  row: number,
  cols: number,
): string[] {
  return Array.from({ length: cols }, (_, col) => readCellText(bridge, terminal, row, col));
}

function readCellText(bridge: WasmBridge, terminal: number, row: number, col: number): string {
  const layout = bridge.layout;

  return bridge.withScratch(layout.structSize('GhosttyGridRef'), (gridRef) => {
    bridge.withScratch(layout.structSize('GhosttyPoint'), (point) => {
      const view = new DataView(bridge.memory.buffer);

      const coordinate = point + layout.fieldOffset('GhosttyPoint', 'value');

      view.setInt32(
        point + layout.fieldOffset('GhosttyPoint', 'tag'),
        layout.enumValue('GhosttyPointTag', 'ACTIVE'),
        true,
      );

      view.setUint16(coordinate + layout.fieldOffset('GhosttyPointCoordinate', 'x'), col, true);
      view.setUint32(coordinate + layout.fieldOffset('GhosttyPointCoordinate', 'y'), row, true);

      bridge.expectSuccess(
        bridge.call('ghostty_terminal_grid_ref', terminal, point, gridRef),
        'find a cell',
      );
    });

    const text = readGraphemes(bridge, gridRef);

    if (text !== '') {
      return text;
    }

    return isSpacer(bridge, gridRef) ? '' : ' ';
  });
}

const codepointSize = 4;

function readGraphemes(bridge: WasmBridge, gridRef: number): string {
  return bridge.withScratch(bridge.layout.usizeSize, (lengthPointer) => {
    const readLength = (): number =>
      new DataView(bridge.memory.buffer).getUint32(lengthPointer, true);

    // With no buffer, the call only answers how many codepoints the cell holds.
    bridge.call('ghostty_grid_ref_graphemes', gridRef, 0, 0, lengthPointer);

    const length = readLength();

    if (length === 0) {
      return '';
    }

    return bridge.withScratch(length * codepointSize, (buffer) => {
      bridge.expectSuccess(
        bridge.call('ghostty_grid_ref_graphemes', gridRef, buffer, length, lengthPointer),
        'read a cell',
      );

      const view = new DataView(bridge.memory.buffer);

      return String.fromCodePoint(
        ...Array.from({ length: readLength() }, (_, index) =>
          view.getUint32(buffer + index * codepointSize, true),
        ),
      );
    });
  });
}

const cellSize = 8;
const wideSize = 4;

// A spacer holds the place of a wide character that sits in the column before it, or that moved to
// the next row because one column was too few.
function isSpacer(bridge: WasmBridge, gridRef: number): boolean {
  const cell = bridge.withScratch(cellSize, (pointer) => {
    bridge.expectSuccess(bridge.call('ghostty_grid_ref_cell', gridRef, pointer), 'read a cell');

    return new DataView(bridge.memory.buffer).getBigUint64(pointer, true);
  });

  const wide = bridge.withScratch(wideSize, (pointer) => {
    const data = bridge.layout.enumValue('GhosttyCellData', 'WIDE');

    bridge.expectSuccess(
      bridge.call('ghostty_cell_get', cell, data, pointer),
      'read the width of a cell',
    );

    return new DataView(bridge.memory.buffer).getInt32(pointer, true);
  });

  return (
    wide === bridge.layout.enumValue('GhosttyCellWide', 'SPACER_TAIL') ||
    wide === bridge.layout.enumValue('GhosttyCellWide', 'SPACER_HEAD')
  );
}
