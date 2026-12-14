/**
 * Stat exports in XML (Hudl, Sportscode and others) come in many shapes.
 * This finds the most table-like repeated element and turns it into rows:
 * each repeated element is a row; its attributes and simple child elements
 * are the columns.
 */

import { parseXml, textOf, walk, type XmlNode } from './xml-text';

export interface XmlTable {
  name: string;
  rows: string[][];
}

function cells(node: XmlNode): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(node.attrs)) out.set(k, v);
  for (const c of node.children) {
    if (c.children.length === 0) out.set(c.name, textOf(c).trim());
    else {
      // One level of nesting, e.g. <stats pts="12" .../> inside <player>.
      for (const [k, v] of Object.entries(c.attrs)) if (!out.has(k)) out.set(k, v);
      for (const g of c.children) if (g.children.length === 0 && !out.has(g.name)) out.set(g.name, textOf(g).trim());
    }
  }
  return out;
}

/** Finds groups of 2+ same-named siblings and returns the best as tables. */
export function parseXmlTables(xml: string): XmlTable[] {
  const root = parseXml(xml);
  const tables: { score: number; table: XmlTable }[] = [];
  for (const parent of walk(root)) {
    const groups = new Map<string, XmlNode[]>();
    for (const c of parent.children) groups.set(c.name, [...(groups.get(c.name) ?? []), c]);
    for (const [name, nodes] of groups) {
      if (nodes.length < 2) continue;
      const rowCells = nodes.map(cells);
      const headers = [...new Set(rowCells.flatMap((m) => [...m.keys()]))];
      if (headers.length < 3) continue;
      const rows = [headers, ...rowCells.map((m) => headers.map((h) => m.get(h) ?? ''))];
      const label = parent.attrs.name ?? parent.attrs.opponent ?? parent.attrs.game ?? name;
      tables.push({ score: nodes.length * headers.length, table: { name: label, rows } });
    }
  }
  return tables.sort((a, b) => b.score - a.score).map((t) => t.table);
}
