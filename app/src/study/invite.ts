import { browseFlag, readJSON, writeJSON } from '../state/persist';
import type { RoleChoice } from '../state/types';

/**
 * D-10 (3.9): one role per participant. The invitation link sets it (`#/studie/velkommen?rolle=fastlege` or
 * `?rolle=dps`); Velkommen then shows that role's card only, and Om deg offers no change of role. The invited role is
 * kept in this browser apart from the study session, so «Ikke deg?» or «Nullstill» does not open the other role.
 * «Se deg rundt», after one's own part, is where the other side is seen, as a view without forms: it ignores the
 * invitation. A link without `rolle` (an old link, a reviewer) shows both cards only in a browser that has no remembered
 * invitation; once a `rolle` link has been opened, that role holds here until a link with the other role is opened.
 */
export const INVITE_KEY = 'atlas.invite';

export function inviteFromQuery(query: URLSearchParams): RoleChoice | undefined {
  const r = (query.get('rolle') ?? '').trim().toLowerCase();
  if (r === 'fastlege' || r === 'gp') return 'fastlege';
  if (r === 'dps' || r === 'dps-kliniker') return 'dps-kliniker';
  return undefined;
}

export function readInvite(): RoleChoice | undefined {
  if (browseFlag()) return undefined;
  const v = readJSON<string>(INVITE_KEY);
  return v === 'fastlege' || v === 'dps-kliniker' ? v : undefined;
}

export function saveInvite(choice: RoleChoice): void {
  if (browseFlag()) return;
  writeJSON(INVITE_KEY, choice);
}

/** The invited role: from the link if it carries one (and then remembered), else as remembered. */
export function invitedRole(query: URLSearchParams): RoleChoice | undefined {
  if (browseFlag()) return undefined;
  const fromLink = inviteFromQuery(query);
  if (fromLink) {
    if (readInvite() !== fromLink) saveInvite(fromLink);
    return fromLink;
  }
  return readInvite();
}
