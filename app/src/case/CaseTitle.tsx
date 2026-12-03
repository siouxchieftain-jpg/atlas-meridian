import { Button, makeStyles, tokens, typographyStyles } from '@fluentui/react-components';
import { ArrowRight16Regular } from '@fluentui/react-icons';
import { useRef, useState, type ReactNode } from 'react';
import type { CaseId } from '../content/types';
import { cases } from '../content';
import { CaseRemaining } from './Scenario';
import { useLang } from '../i18n/i18n';
import { Breadcrumbs, type Crumb } from '../patterns/layout';
import { PageHeading } from '../shell/PageHeading';
import { useWork } from '../state/work';
import { browseFlag } from '../state/persist';
import { NextMark } from '../patterns/basics';
import { useFormHostOptional } from '../study/formHost';

const useStyles = makeStyles({
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    backgroundColor: tokens.colorNeutralBackground1,
    borderRadius: tokens.borderRadiusLarge,
    boxShadow: tokens.shadow2,
    paddingInline: tokens.spacingHorizontalXL,
    paddingBlock: tokens.spacingVerticalL,
    minWidth: 0,
    '@media (forced-colors: active)': { border: '1px solid CanvasText' },
  },
  row: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap', rowGap: tokens.spacingVerticalS },
  avatar: {
    width: '44px',
    height: '44px',
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground2,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    ...typographyStyles.body1Strong,
    flexShrink: 0,
  },
  who: { display: 'flex', flexDirection: 'column', minWidth: 0, flexGrow: 1 },
  h1: { ...typographyStyles.title3 },
  side: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalXS, alignItems: 'center' },
  flag: {
    ...typographyStyles.caption1,
    color: tokens.colorNeutralForeground2,
    backgroundColor: tokens.colorNeutralBackground3,
    borderRadius: tokens.borderRadiusMedium,
    paddingInline: tokens.spacingHorizontalS,
    paddingBlock: tokens.spacingVerticalXXS,
    margin: 0,
  },
});

/**
 * The case's title card: breadcrumb, the patient as the view's one h1, a
 * line under it and neutral chips. The document title never carries the
 * patient's name (G-04).
 */
export function CaseTitle({
  caseId,
  crumbs,
  docTitle,
  heading,
  sub,
  side,
}: {
  caseId: CaseId;
  crumbs: Crumb[];
  docTitle: string;
  /** Defaults to the patient's name and age. */
  heading?: string;
  sub?: ReactNode;
  side?: ReactNode;
}) {
  const cls = useStyles();
  const { s, t } = useLang();
  const work = useWork();
  const c = cases[caseId];
  // Study mode (3.4): the list crumb leads to the list the case was opened from, named as in review mode.
  const items = crumbs;
  return (
    <section className={cls.card} aria-label={s('patientLabel')}>
      <Breadcrumbs items={items} label={s('breadcrumbs')} />
      <div className={cls.row}>
        <span className={cls.avatar} aria-hidden="true">
          {c.patient.initials}
        </span>
        <div className={cls.who}>
          <PageHeading title={docTitle} className={cls.h1} sub={sub}>
            {heading ?? s('patientAge', { name: c.patient.name, age: c.patient.age })}
          </PageHeading>
        </div>
        {side && <div className={cls.side}>{side}</div>}
      </div>
      {/* Where the case stands, while it is not done (3.8, F107): the study only, never on the briefing (its button says it). */}
      {work.mode === 'study' && work.phase(caseId) !== 'briefing' && <CaseRemaining caseId={caseId} role={work.viewer} phase={work.phase(caseId)} />}
      {work.mode === 'study' && work.phase(caseId) === 'page2' && !browseFlag() && !work.formSent(caseId) && <DecisionPauseCard caseId={caseId} />}
      {/* A note for reviewers that a case's clinical details still await a clinician's check; never in the study. */}
      {c.draftFlag && work.mode === 'review' && (
        <p className={cls.flag}>
          <strong>{s('draftFlagLabel')}:</strong> {t(c.draftFlag)}
        </p>
      )}
    </section>
  );
}

/**
 * 3.9.1 (ruling B-11): after the participant's own decision, the form opens at the two questions on the decision with
 * ATLAS (D2, B2), before the other side's reply. ATLAS cannot see Nettskjema's pages, so the participant says when they
 * have answered; the case then goes on to the reply, and the rest of the form waits for the summary (D-3).
 */
function DecisionPauseCard({ caseId }: { caseId: CaseId }) {
  const { s } = useLang();
  const work = useWork();
  const host = useFormHostOptional();
  // Check 16: «Jeg har svart» counts the form's page changes since the card came. From the stop page before the decision,
  // two moves reach the stop page after it; fewer, and ATLAS asks once more before it goes on (as on page 1).
  const moves = host?.form?.caseId === caseId ? host.form.pageChanges : 0;
  const start = useRef<number | null>(null);
  if (start.current === null && host?.form?.caseId === caseId) start.current = moves;
  const moved = start.current !== null && moves - start.current >= 2;
  const [asked, setAsked] = useState(false);
  const done = () => {
    if (moved || asked || work.formSent(caseId)) work.decisionPause?.(caseId, false);
    else setAsked(true);
  };
  return (
    <div data-decision-pause="" role="group" aria-label={s('decisionPauseTitle')} style={{ display: 'grid', gap: 8 }}>
      <strong>{s('decisionPauseTitle')}</strong>
      <p style={{ margin: 0 }}>{s('decisionPauseText')}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <Button appearance="secondary" onClick={() => work.decisionPause?.(caseId, true)}>
          {s('decisionPauseOpen')}
        </Button>
        <NextMark on>
          <Button appearance="primary" icon={<ArrowRight16Regular />} iconPosition="after" onClick={done}>
            {asked && !moved ? s('decisionPauseDoneAgain') : s('decisionPauseDone')}
          </Button>
        </NextMark>
      </div>
      {asked && !moved && (
        <p style={{ margin: 0 }} role="status" data-decision-not-moved="">
          {s('decisionPauseNotMoved')}
        </p>
      )}
    </div>
  );
}
