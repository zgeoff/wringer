const blockNames =
  'address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|pre|script|search|section|style|summary|table|tbody|td|textarea|tfoot|th|thead|title|tr|track|ul';

// How a line starts that opens a block of HTML, even straight after a line of a paragraph: a
// comment or a declaration, or a tag that HTML lays out as a block. Any other tag is text.
export const htmlBlockStartPattern = new RegExp(
  String.raw`^ {0,3}<(?:!(?:--|\[CDATA\[|[a-z])|\?|/?(?:${blockNames})(?:\s|/?>|$))`,
  'iu',
);
