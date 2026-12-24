// Each campaign's own stamp (ux/redesign/flourish/BUILD.md "Stamps"): the same one in the list, on the campaign page, in
// the send sheet and on the status pages. Chosen from the id, so nothing is stored; stamps repeat. Art and sizes: `.stamp`
// in globals.css. Not Envelope.tsx's `Stamp`, which is the "Starts now" one.

export const STAMPS = ['chess', 'ferry', 'hdb', 'hornbill', 'kite', 'kopi', 'kueh', 'mrt', 'orchid', 'otter', 'raintree', 'tiffin'] as const;

/** Ids count up, so campaigns made one after another get different stamps. */
export const stampFor = (campaignId: number) => STAMPS[campaignId % STAMPS.length]!;

/** Decorative: the status is always said in words too. `cancelled`: only once the campaign has finished sending. */
export function CampaignStamp({ id, cancelled, className = '' }: { id: number; cancelled?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-stamp={stampFor(id)}
      data-cancelled={cancelled || undefined}
      className={`stamp ${className}`}
      style={{ rotate: `${(id % 3) * 3 - 4}deg` }}
    />
  );
}
