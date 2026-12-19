'use client';
import { useStaticSearch } from 'fumadocs-core/search/client';
import {
  SearchDialog,
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogOverlay,
} from 'fumadocs-ui/components/dialog/search';
import type { SharedProps } from 'fumadocs-ui/contexts/search';
import { CONTACT_URL } from '@/components/chrome';

// Fumadocs' DefaultSearchDialog fetches from a server; a static export reads the prebuilt /search.json instead
// (UX-73 docs/README.md §3). With no query it lists the pages officers ask about most.
const START = [
  ['Your recipients file', '/recipients-file/'],
  ['Personalise with fields', '/fields/'],
  ['Send a test', '/send-a-test/'],
  ['Sending status and report', '/status/'],
].map(([name, url]) => ({ type: 'page' as const, id: url!, content: name!, url: url! }));

export default function Search(props: SharedProps) {
  const search = useStaticSearch({ from: '/search.json' });
  const Empty = () => (
    <p className="pw-search-empty">
      Nothing matches &ldquo;{search.search}&rdquo;. Try another word, or <a href={CONTACT_URL}>contact us</a>.
    </p>
  );
  return (
    <SearchDialog {...search} {...props}>
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList defaultItems={START} Empty={Empty} />
      </SearchDialogContent>
    </SearchDialog>
  );
}
