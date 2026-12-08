import { decisionStopPossible, decisionStopReached } from '../study/decisionStop';
import { findForm } from '../study/PreviewForm';
import { useAtlasAnnounce } from '../patterns/announce';
import { Button, makeStyles, mergeClasses, tokens, typographyStyles } from '@fluentui/react-components';
import { ArrowRight16Regular, Beaker16Regular, Clock16Regular } from '@fluentui/react-icons';
import { useRef, useState, type ReactNode, useEffect } from 'react';
import type { CaseId } from '../content/types';
import { cases } from '../content';
import { CaseRemaining } from './Scenario';
import { guideImage } from '../theme/constants';
import { useWidth } from '../patterns/useWidth';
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
  // 3.9.5 (ruling B-21, mock L): the case page's head in the study. One panel: a soft organza band at its top, fading
  // into white, then the patient, what the case is, and the facts the briefing gave; ATLAS's place and the work follow in
  // the same panel.
  intro: { position: 'relative', isolation: 'isolate', overflow: 'hidden', paddingBlockStart: '76px', paddingInline: tokens.spacingHorizontalXXL, paddingBlockEnd: tokens.spacingVerticalXXL, gap: tokens.spacingVerticalL },
  band: {
    position: 'absolute',
    insetInline: 0,
    top: 0,
    height: '88px',
    zIndex: -1,
    backgroundImage: `linear-gradient(180deg, rgba(255, 255, 255, 0) 35%, ${tokens.colorNeutralBackground1} 100%), ${guideImage}`,
    backgroundSize: 'auto, cover',
    backgroundRepeat: 'no-repeat',
    pointerEvents: 'none',
    '@media (forced-colors: active)': { display: 'none' },
    '@media print': { display: 'none' },
  },
  // Each case its own cut of the organza (3.9.5, 2a): another part of the cloth, some mirrored.
  mirror: { transform: 'scaleX(-1)' },
  avatar40: { width: '40px', height: '40px' },
  introGrid: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', columnGap: '32px', rowGap: tokens.spacingVerticalL, alignItems: 'start' },
  introGridWide: { gridTemplateColumns: 'minmax(0, 560px) minmax(260px, 360px)', justifyContent: 'space-between' },
  introText: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, minWidth: 0 },
  tags: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalS, marginBlockEnd: tokens.spacingVerticalXS },
  tag: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    minHeight: '24px',
    paddingInline: tokens.spacingHorizontalS,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground2,
    ...typographyStyles.caption1,
    '@media (forced-colors: active)': { border: '1px solid CanvasText' },
  },
  task: { ...typographyStyles.body1, margin: 0, color: tokens.colorNeutralForeground1, maxWidth: '640px' },
  note: { ...typographyStyles.caption1, margin: 0, color: tokens.colorNeutralForeground3 },
  facts: { minWidth: 0 },
  factsWide: { borderLeft: `1px solid ${tokens.colorNeutralStroke2}`, paddingInlineStart: tokens.spacingHorizontalXXL },
  factsTitle: { ...typographyStyles.body1Strong, margin: 0, marginBlockEnd: tokens.spacingVerticalXS, color: tokens.colorNeutralForeground1 },
  factsList: { margin: 0 },
  fact: {
    display: 'grid',
    gridTemplateColumns: '112px minmax(0, 1fr)',
    columnGap: tokens.spacingHorizontalS,
    paddingBlock: tokens.spacingVerticalS,
    '& + &': { borderTop: `1px solid ${tokens.colorNeutralStroke2}` },
  },
  factLabel: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground3, paddingBlockStart: '2px' },
  factValue: { ...typographyStyles.body1, margin: 0, color: tokens.colorNeutralForeground1 },
  // What follows the head in the same panel: ATLAS's place, then the work, a line between.
  sheet: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXL, minWidth: 0, marginBlockStart: tokens.spacingVerticalS },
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
  intro,
  children,
}: {
  caseId: CaseId;
  crumbs: Crumb[];
  docTitle: string;
  /** Defaults to the patient's name and age. */
  heading?: string;
  sub?: ReactNode;
  side?: ReactNode;
  /** The study's case page head (3.9.5): the organza band, the case's tags and task, and the facts the briefing gave. */
  intro?: boolean;
  /** In the head's panel, after it (3.9.5): ATLAS's place and the work. */
  children?: ReactNode;
}) {
  const cls = useStyles();
  const { s, t } = useLang();
  const work = useWork();
  const c = cases[caseId];
  // Study mode (3.4): the list crumb leads to the list the case was opened from, named as in review mode.
  const items = crumbs;
  // The head's two columns side by side when its panel is wide enough; the facts under the task otherwise.
  const [gridRef, gridWidth] = useWidth<HTMLDivElement>();
  const wide = gridWidth >= 852;
  return (
    <section className={mergeClasses(cls.card, intro && cls.intro)} aria-label={s('patientLabel')} data-case-head={intro ? caseId : undefined}>
      {intro && <div className={mergeClasses(cls.band, CUT[caseId]?.mirror && cls.mirror)} style={{ backgroundPosition: `0 0, ${CUT[caseId]?.at ?? 'center 42%'}` }} aria-hidden="true" data-case-band={caseId} />}
      <Breadcrumbs items={items} label={s('breadcrumbs')} />
      <div className={cls.row}>
        <span className={mergeClasses(cls.avatar, intro && cls.avatar40)} aria-hidden="true">
          {c.patient.initials}
        </span>
        <div className={cls.who}>
          <PageHeading title={docTitle} className={cls.h1} sub={sub}>
            {heading ?? s('patientAge', { name: c.patient.name, age: c.patient.age })}
          </PageHeading>
        </div>
        {side && <div className={cls.side}>{side}</div>}
      </div>
      {intro ? (
        <div ref={gridRef} className={mergeClasses(cls.introGrid, wide && cls.introGridWide)}>
          <div className={cls.introText}>
            <CaseIntroText caseId={caseId} />
            {work.mode === 'study' && work.phase(caseId) !== 'briefing' && <CaseRemaining caseId={caseId} role={work.viewer} phase={work.phase(caseId)} />}
            {work.mode === 'study' && work.phase(caseId) === 'page2' && !browseFlag() && !work.formSent(caseId) && <DecisionPauseCard caseId={caseId} />}
          </div>
          <CaseFacts caseId={caseId} wide={wide} />
        </div>
      ) : (
        <>
          {/* Where the case stands, while it is not done (3.8, F107): the study only, never on the briefing (its button says it). */}
          {work.mode === 'study' && work.phase(caseId) !== 'briefing' && <CaseRemaining caseId={caseId} role={work.viewer} phase={work.phase(caseId)} />}
          {work.mode === 'study' && work.phase(caseId) === 'page2' && !browseFlag() && !work.formSent(caseId) && <DecisionPauseCard caseId={caseId} />}
        </>
      )}
      {/* A note for reviewers that a case's clinical details still await a clinician's check; never in the study. */}
      {c.draftFlag && work.mode === 'review' && (
        <p className={cls.flag}>
          <strong>{s('draftFlagLabel')}:</strong> {t(c.draftFlag)}
        </p>
      )}
      {children && <div className={cls.sheet}>{children}</div>}
    </section>
  );
}

/** Each case's cut of the organza for the head's band (3.9.5, 2a). */
const CUT: Partial<Record<CaseId, { at: string; mirror?: boolean }>> = {
  kari: { at: 'center 42%' },
  erlend: { at: '18% 28%', mirror: true },
  astrid: { at: '82% 72%' },
  torbjorn: { at: '50% 90%', mirror: true },
};

const ORDER: Partial<Record<CaseId, number>> = { kari: 1, erlend: 2, astrid: 3, torbjorn: 4 };

/** The head's left column: the case's place in the study and its kind, the time, and the task the briefing gave. */
function CaseIntroText({ caseId }: { caseId: CaseId }) {
  const cls = useStyles();
  const { s, t } = useLang();
  const work = useWork();
  const c = cases[caseId];
  const b = work.viewer === 'gp' ? c.gp.briefing : c.dps?.briefing;
  if (!b) return null;
  const n = ORDER[caseId];
  const kind = b.scenario ? t(b.scenario.kind) : '';
  const where = n ? `${s('caseOf', { n, total: 4 })}${kind ? ` · ${kind.charAt(0).toLocaleUpperCase() + kind.slice(1)}` : ''}` : s('extraCase');
  return (
    <>
      <div className={cls.tags}>
        <span className={cls.tag}>{where}</span>
        <span className={cls.tag}>
          <Clock16Regular aria-hidden="true" />
          {t(b.time)}
        </span>
        <span className={cls.tag}>
          <Beaker16Regular aria-hidden="true" />
          {s('fictionalPatient')}
        </span>
      </div>
      <p className={cls.task}>{t(b.task)}</p>
      {work.mode === 'study' && n && <p className={cls.note}>{s('caseStartNote')}</p>}
    </>
  );
}

/** The head's right column: the facts the briefing gave, as label and value («Om henvisningen», «Om saken»). */
function CaseFacts({ caseId, wide }: { caseId: CaseId; wide: boolean }) {
  const cls = useStyles();
  const { s, t } = useLang();
  const work = useWork();
  const c = cases[caseId];
  const b = work.viewer === 'gp' ? c.gp.briefing : c.dps?.briefing;
  if (!b) return null;
  return (
    <div className={mergeClasses(cls.facts, wide && cls.factsWide)} data-case-facts="">
      <h2 className={cls.factsTitle}>{s(work.viewer === 'gp' ? 'about' : 'aboutReferral')}</h2>
      <dl className={cls.factsList}>
        {b.rows.map((r) => (
          <div key={t(r.label)} className={cls.fact}>
            <dt className={cls.factLabel}>{t(r.label)}</dt>
            <dd className={cls.factValue}>{t(r.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * 3.9.1 (ruling B-11): after the participant's own decision, the form opens at the two questions on the decision with
 * ATLAS (D2, B2), before the other side's reply; the rest of the form waits for the summary (D-3).
 * 3.9.7 (ruling B-24): one voice, one marked press at a time. In the practice form ATLAS sees the page and moves on by
 * itself. In Nettskjema it cannot (`decisionStop.ts`): the participant presses «Jeg har svart», which is marked only
 * once the form has moved far enough to be at its «Takk» page; a press before that asks once. In a new tab the press is
 * marked from the start (ATLAS sees nothing there).
 */
function DecisionPauseCard({ caseId }: { caseId: CaseId }) {
  const { s } = useLang();
  const work = useWork();
  const host = useFormHostOptional();
  const announce = useAtlasAnnounce();
  const form = host?.form?.caseId === caseId ? host.form : undefined;
  const def = form ? findForm(form.formKey) : undefined;
  const sig = form ? { route: form.route, pageIndex: form.pageIndex, pageChanges: form.pageChanges } : undefined;
  const auto = form?.route === 'preview';
  const reached = !!form && !!sig && form.stage === 'mid' && decisionStopReached(sig, def);
  const possible = !!form && !!sig && decisionStopPossible(sig, def);
  const went = useRef(false);
  useEffect(() => {
    if (!reached || went.current) return;
    went.current = true;
    announce(s('decisionAutoNext'));
    work.decisionPause?.(caseId, false);
  }, [reached, caseId, work, announce, s]);
  const [asked, setAsked] = useState(false);
  const formShown = !!host?.visible && !!form;
  const inPanel = form?.route === 'panel';
  // The press is the next step: in a tab always; in the panel once the form can be at «Takk»; never in the practice form.
  const marked = !auto && formShown ? !inPanel || possible : !auto && !formShown && !inPanel;
  const done = () => {
    if (inPanel && !possible && !asked) {
      setAsked(true);
      return;
    }
    work.decisionPause?.(caseId, false);
  };
  return (
    <div data-decision-pause="" role="group" aria-label={s('decisionPauseTitle')} style={{ display: 'grid', gap: 8 }}>
      <strong>{s('decisionPauseTitle')}</strong>
      <p style={{ margin: 0 }}>{s(auto ? 'decisionPauseAuto' : 'decisionPauseText')}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {!formShown && (inPanel || auto) && (
          <NextMark on>
            <Button appearance="primary" onClick={() => work.decisionPause?.(caseId, true)}>
              {s('decisionPauseOpen')}
            </Button>
          </NextMark>
        )}
        {!auto && (
          <NextMark on={marked}>
            <Button
              appearance={marked ? 'primary' : 'secondary'}
              icon={<ArrowRight16Regular />}
              iconPosition="after"
              onClick={done}
              data-decision-done=""
            >
              {asked && !possible ? s('decisionPauseDoneAgain') : s('decisionPauseDone')}
            </Button>
          </NextMark>
        )}
      </div>
      {asked && !possible && (
        <p style={{ margin: 0 }} role="status" data-decision-not-moved="">
          {s('decisionPauseNotMoved')}
        </p>
      )}
    </div>
  );
}
