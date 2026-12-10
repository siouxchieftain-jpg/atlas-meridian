import { Button } from '@fluentui/react-components';
import { ArrowRight16Regular } from '@fluentui/react-icons';
import type { CaseId } from '../content/types';
import { useLang } from '../i18n/i18n';
import { navigate } from '../router/router';
import { useWork, type WorkApi } from '../state/work';
import { Actions } from '../patterns/layout';
import { useCaseStatus } from './useCaseStatus';

/**
 * 3.10 (ruling B-27, item 9): no «Sendt» page in the study. What was sent stays on the page where it was sent, which
 * says so; while the form waits, the box in the case head says what to do; once it no longer waits, this button goes on
 * to the case's next page. Study only: review mode keeps its «Sendt» page.
 */
export function SentGoOn({ caseId }: { caseId: CaseId }) {
  const { s } = useLang();
  const work = useWork();
  const status = useCaseStatus(caseId);
  if (work.mode !== 'study' || work.sandbox || work.held(caseId)) return null;
  const next = status.next;
  return (
    <Actions>
      <Button
        appearance="primary"
        icon={<ArrowRight16Regular />}
        iconPosition="after"
        data-sent-go-on=""
        onClick={() => (next === 'oppsummering' ? work.toSummary(caseId) : navigate(work.casePath(caseId, next)))}
      >
        {s('continue')}
      </Button>
    </Actions>
  );
}

/**
 * After a send in the study: the page stays, and comes back to its head, where the box for the questions on the decision
 * (or the «Nå» line) says what comes next. Review mode goes to its «Sendt» page as before.
 */
export function afterSend(work: WorkApi, caseId: CaseId) {
  if (work.mode !== 'study' || work.sandbox) {
    work.go(work.casePath(caseId, 'sendt'));
    return;
  }
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  // Check 32: the box may draw a moment after the send; look for it for up to a second.
  let tries = 0;
  const look = () => {
    const target = document.querySelector<HTMLElement>('[data-decision-pause]') ?? (tries >= 9 ? document.querySelector<HTMLElement>('[data-case-remaining]') : null);
    if (target) {
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    } else if (tries++ < 9) window.setTimeout(look, 110);
  };
  window.setTimeout(look, 80);
}
