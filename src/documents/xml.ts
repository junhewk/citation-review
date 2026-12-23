import { SaxesParser } from 'saxes';
import { unzipSync, zipSync } from 'fflate';
import { ensure, Fault } from '../core/common.js';

export type XmlNode = {
  name: string;
  local: string;
  uri: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  parent?: XmlNode;
  text: string;
  start: number;
  openEnd: number;
  closeStart: number;
  end: number;
};
export const xmlEscape = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
export const utf8 = (value: Uint8Array) =>
  new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(value);
export const bytes = (text: string) => new TextEncoder().encode(text);
export const attr = (node: XmlNode, local: string) =>
  Object.entries(node.attrs).find(([name]) => name.split(':').at(-1) === local)?.[1];
export const descendants = function* (node: XmlNode): Generator<XmlNode> {
  for (const child of node.children) {
    yield child;
    yield* descendants(child);
  }
};
export function xml(source: string, allowDoctype = false) {
  const root: XmlNode = {
    name: '',
    local: '',
    uri: '',
    attrs: {},
    children: [],
    text: '',
    start: 0,
    openEnd: 0,
    closeStart: source.length,
    end: source.length,
  };
  const stack = [root];
  const parser = new SaxesParser({ xmlns: true });
  let openStart = 0;
  parser.on('doctype', () => ensure(allowDoctype, 'unsafe_xml', 'Use a document with standard package XML.'));
  parser.on('opentagstart', (tag) => {
    openStart = source.lastIndexOf('<', parser.position - tag.name.length);
  });
  parser.on('opentag', (tag) => {
    ensure(stack.length < 256, 'xml_too_deep', 'The document is nested too deeply to read safely.');
    const parent = stack.at(-1)!;
    const node: XmlNode = {
      name: tag.name,
      local: tag.local,
      uri: tag.uri,
      attrs: Object.fromEntries(Object.values(tag.attributes).map((value) => [value.name, value.value])),
      text: '',
      children: [],
      parent,
      start: openStart,
      openEnd: parser.position,
      closeStart: parser.position,
      end: parser.position,
    };
    parent.children.push(node);
    stack.push(node);
  });
  parser.on('text', (value) => {
    stack.at(-1)!.text += value;
  });
  parser.on('cdata', (value) => {
    stack.at(-1)!.text += value;
  });
  parser.on('closetag', (tag) => {
    const node = stack.pop()!;
    node.end = parser.position;
    if (!tag.isSelfClosing) node.closeStart = source.lastIndexOf('</', node.end - 1);
  });
  try {
    parser.write(source).close();
  } catch (error) {
    if (error instanceof Fault) throw error;
    throw new Fault('invalid_xml', 'The document holds XML that cannot be read.');
  }
  return root;
}
export function textOf(node: XmlNode | undefined, source: string): string {
  if (!node) return '';
  if (!node.children.length) return node.text;
  let position = node.openEnd;
  let result = '';
  const decode = (value: string) =>
    value
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gu, '$1')
      .replace(/<!--[\s\S]*?-->/gu, '')
      .replace(/&(amp|lt|gt|quot|apos|#x[0-9a-f]+|#[0-9]+);/giu, (_, entity: string) => {
        if (entity.startsWith('#'))
          return String.fromCodePoint(
            Number(entity.startsWith('#x') ? '0x' + entity.slice(2) : entity.slice(1))
          );
        return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[entity] ?? '';
      });
  for (const child of node.children) {
    result += decode(source.slice(position, child.start)) + textOf(child, source);
    position = child.end;
  }
  return result + decode(source.slice(position, node.closeStart));
}

export function archive(data: Uint8Array) {
  let total = 0;
  let entries = 0;
  const names = new Set<string>();
  try {
    const content = unzipSync(data, {
      filter: ({ name, originalSize }) => {
        total += originalSize;
        entries++;
        ensure(
          entries <= 20000 && total <= 160 * 1024 * 1024 && originalSize <= 96 * 1024 * 1024,
          'package_size_limit',
          'Use a smaller document package.'
        );
        ensure(
          !names.has(name) &&
            !name.includes('\\') &&
            !name.startsWith('/') &&
            !name.split('/').includes('..'),
          'invalid_package',
          'The document package is damaged or unusual and was not read.'
        );
        names.add(name);
        return true;
      },
    });
    ensure(names.size > 0, 'invalid_package', 'The document package is damaged or unusual and was not read.');
    return content;
  } catch (error) {
    if (error instanceof Fault) throw error;
    throw new Fault('invalid_package', 'This file is not a readable document package.');
  }
}
export function pack(parts: Record<string, Uint8Array>) {
  return zipSync(parts, { level: 6 });
}
