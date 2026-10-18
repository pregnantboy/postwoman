// Test helper.
/** DOM-canonical HTML: attributes sorted, `style` re-serialised, so only real changes count. */
export function canonical(html: string): string {
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return (node as Text).data;
    const el = node as HTMLElement;
    const inner = [...el.childNodes].map(walk).join('');
    if (node.nodeType !== Node.ELEMENT_NODE) return inner;
    if (el.hasAttribute('style')) el.setAttribute('style', el.style.cssText);
    const attrs = [...el.attributes].map((a) => ` ${a.name}="${a.value}"`).sort().join('');
    return `<${el.localName}${attrs}>${inner}</${el.localName}>`;
  };
  return walk(new DOMParser().parseFromString(html, 'text/html').body);
}
