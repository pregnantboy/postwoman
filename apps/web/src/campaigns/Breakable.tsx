import { Fragment } from 'react';

/**
 * Text that may hold CSV column names ("a_very_long_reference_number_column"): a line-break chance after
 * each underscore, so long names wrap at a word boundary, not mid-word (UX-39 L1).
 */
export function Breakable({ text }: { text: string }) {
  const parts = text.split('_');
  return parts.map((part, i) => (
    <Fragment key={i}>
      {part}
      {i < parts.length - 1 && (
        <>
          _<wbr />
        </>
      )}
    </Fragment>
  ));
}
