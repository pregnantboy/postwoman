// The build-time switch for Singpass-verified email in the guide (S-158, D-211). Off unless the build sets
// SINGPASS_VERIFIED_EMAIL=true, as the app's own switch is off unless set. Off: its page is left out of the site (and so
// the sidebar, home and search), and every `<Singpass>…</Singpass>` passage elsewhere is removed, with the list item or
// paragraph it fills. On: the passages stay, unwrapped.
export const singpassOn = process.env.SINGPASS_VERIFIED_EMAIL === 'true';
export const SINGPASS_PAGE = 'singpass-verified-email.mdx';

interface Node {
  type: string;
  name?: string;
  value?: string;
  children?: Node[];
}

const isSingpass = (n: Node) => (n.type === 'mdxJsxFlowElement' || n.type === 'mdxJsxTextElement') && n.name === 'Singpass';
const blank = (n: Node) => n.type === 'text' && !n.value?.trim();
/** A node that holds nothing but Singpass passages: a passage, or a paragraph or list item made only of them. */
const onlySingpass = (n: Node): boolean =>
  isSingpass(n) || ((n.type === 'paragraph' || n.type === 'listItem') && !!n.children?.length && n.children.every((c) => blank(c) || onlySingpass(c)) && n.children.some((c) => !blank(c)));

const BLOCK = new Set(['paragraph', 'heading', 'list', 'listItem', 'blockquote', 'code', 'table', 'thematicBreak', 'html', 'mdxJsxFlowElement']);
/** A passage's content in its place. A one-line `<Singpass>…</Singpass>` parses as a flow element holding inline content,
 *  which goes back in a paragraph, as it would be without the tags (so a tight list item stays one line). */
const unwrap = (n: Node): Node[] => {
  const kids = n.children ?? [];
  return n.type === 'mdxJsxFlowElement' && kids.length && !kids.some((k) => BLOCK.has(k.type)) ? [{ type: 'paragraph', children: kids }] : kids;
};

function transform(node: Node, on: boolean): void {
  if (!node.children) return;
  node.children = node.children.flatMap((child) => {
    if (!on && onlySingpass(child)) return [];
    transform(child, on);
    return isSingpass(child) ? (on ? unwrap(child) : []) : [child];
  });
}

/** Remark plugin: removes (off) or unwraps (on) the `<Singpass>` passages. Runs before the structure plugin, so search matches the page. */
export function remarkSingpass({ on }: { on: boolean }) {
  return (tree: Node) => transform(tree, on);
}
