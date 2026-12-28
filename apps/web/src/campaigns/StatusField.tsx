import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { COLUMN, PageHeading, type Field } from '../shell.js';
import { useDraft } from './CampaignLayout.js';
import { TitleWithRename } from './RenameDialog.js';
import './campaign.css';

/**
 * The coloured field at the top of a run's page (ux/redesign/flourish/BUILD.md "Sending", "Sent"): the way back, the
 * name, then the page's own parts. The layout's Page is `bare` here, so the field is the page's, in the run's colour;
 * campaign.css gives the bar's tab the same one. `held`: a finished run, where the postie holds the letter up.
 */
export function StatusField({ field, held = false, children }: { field: Field; held?: boolean; children: ReactNode }) {
  const { draft } = useDraft();
  return (
    <div data-field={field} className={held ? 'run run--held' : 'run'}>
      <div className="stock">
        <div className={`${COLUMN} stock__in`}>
          <div className="run__head">
            <Link to="/campaigns" className="inline-block underline underline-offset-[0.16em]">
              Back to campaigns
            </Link>
            <div className="mt-1">
              <TitleWithRename>
                <PageHeading>{draft.name}</PageHeading>
              </TitleWithRename>
            </div>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
