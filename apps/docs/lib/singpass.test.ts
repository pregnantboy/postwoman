import { describe, expect, it } from 'vitest';
import { remarkSingpass } from './singpass';

// S-158: the guide's build-time switch on hand-made mdast, in the shapes MDX gives `<Singpass>` (both builds were also
// checked with `next build`: off, no "singpass" anywhere in out/; on, today's pages).
const text = (value: string) => ({ type: 'text', value });
const passage = (type: 'mdxJsxFlowElement' | 'mdxJsxTextElement') => ({ type, name: 'Singpass', attributes: [], children: [text('Singpass words')] });
const tree = () => ({
  type: 'root',
  children: [
    { type: 'list', children: [{ type: 'listItem', children: [{ type: 'paragraph', children: [text('Step one')] }] }, { type: 'listItem', children: [passage('mdxJsxFlowElement')] }] },
    { type: 'paragraph', children: [text('Kept, '), passage('mdxJsxTextElement'), text(' and kept.')] },
    passage('mdxJsxFlowElement'),
  ],
});
const run = (on: boolean) => {
  const t = tree();
  remarkSingpass({ on })(t);
  return t;
};

describe('remarkSingpass (S-158)', () => {
  it('off: removes each passage, and the list item that held only one', () => {
    expect(run(false).children).toEqual([
      { type: 'list', children: [{ type: 'listItem', children: [{ type: 'paragraph', children: [text('Step one')] }] }] },
      { type: 'paragraph', children: [text('Kept, '), text(' and kept.')] },
    ]);
  });

  it('on: unwraps each passage; a flow one holding inline content goes back in a paragraph', () => {
    expect(run(true).children).toEqual([
      { type: 'list', children: [{ type: 'listItem', children: [{ type: 'paragraph', children: [text('Step one')] }] }, { type: 'listItem', children: [{ type: 'paragraph', children: [text('Singpass words')] }] }] },
      { type: 'paragraph', children: [text('Kept, '), text('Singpass words'), text(' and kept.')] },
      { type: 'paragraph', children: [text('Singpass words')] },
    ]);
  });
});
