import { decisionStopPossible } from '../study/decisionStop';
import { findForm } from '../study/PreviewForm';
import { Button, makeStyles, mergeClasses, tokens, typographyStyles } from '@fluentui/react-components';
import { ArrowLeft16Regular, ArrowRight16Regular, Beaker16Regular, Clock16Regular } from '@fluentui/react-icons';
import { navigate, useRoute } from '../router/router';
import { viewAllowed, type CaseView } from '../engine/flow';
import { useCaseStatus } from './useCaseStatus';
import type { StringKey } from '../i18n/strings';
import { useState, type ReactNode } from 'react';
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
  crumbRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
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
  // B-26: the facts sit beside the task, not at the panel's far edge with an empty field between.
  introGridWide: { gridTemplateColumns: 'minmax(0, 600px) minmax(260px, 400px)', justifyContent: 'start' },
  // 3.10.1: with room, «Slik gjør du det her» takes the head's empty third column.
  introGridThree: { gridTemplateColumns: 'minmax(0, 600px) minmax(240px, 360px) minmax(240px, 360px)' },
  pg: { minWidth: 0, maxWidth: '560px' },
  pgWide: { borderLeft: `1px solid ${tokens.colorNeutralStroke2}`, paddingInlineStart: tokens.spacingHorizontalXXL },
  pgList: { margin: 0, paddingInlineStart: '1.4em', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS, ...typographyStyles.body1 },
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
      <div className={cls.crumbRow}>
        <Breadcrumbs items={items} label={s('breadcrumbs')} />
        {work.mode === 'study' && <CaseBack caseId={caseId} />}
      </div>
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
        <div ref={gridRef} className={mergeClasses(cls.introGrid, wide && cls.introGridWide, gridWidth >= 1300 && work.mode === 'study' && work.phase(caseId) !== 'briefing' && cls.introGridThree)}>
          <div className={cls.introText}>
            <CaseIntroText caseId={caseId} />
            {work.mode === 'study' && work.phase(caseId) !== 'briefing' && <CaseRemaining caseId={caseId} role={work.viewer} phase={work.phase(caseId)} />}
            {work.mode === 'study' && work.phase(caseId) === 'page2' && !browseFlag() && !work.formSent(caseId) && <DecisionPauseCard caseId={caseId} />}
          </div>
          <CaseFacts caseId={caseId} wide={wide} />
          {work.mode === 'study' && <PageGuide caseId={caseId} wide={wide} />}
        </div>
      ) : (
        <>
          {/* Where the case stands, while it is not done (3.8, F107): the study only, never on the briefing (its button says it). */}
          {work.mode === 'study' && work.phase(caseId) !== 'briefing' && <CaseRemaining caseId={caseId} role={work.viewer} phase={work.phase(caseId)} />}
          {work.mode === 'study' && work.phase(caseId) === 'page2' && !browseFlag() && !work.formSent(caseId) && <DecisionPauseCard caseId={caseId} />}
          {work.mode === 'study' && <PageGuide caseId={caseId} wide={false} />}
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
 * 3.9.8 (ruling B-24): one flow and one marked press at a time. The participant answers in the form, which ends on a
 * «Takk» page that says to press «Jeg har svart»; that press is marked only once the form is (practice form) or can be
 * (Nettskjema, by its page count) on that page, and a press before that asks once. In a new tab it is marked at once.
 */
function DecisionPauseCard({ caseId }: { caseId: CaseId }) {
  const { s } = useLang();
  const work = useWork();
  const host = useFormHostOptional();
  const form = host?.form?.caseId === caseId ? host.form : undefined;
  const watched = form?.route === 'panel' || form?.route === 'preview';
  const possible = !!form && decisionStopPossible({ route: form.route, pageIndex: form.pageIndex, pageChanges: form.pageChanges }, findForm(form.formKey));
  const [asked, setAsked] = useState(false);
  const formShown = !!host?.visible && !!form;
  // One marked press: «Åpne skjemaet» while a watched form is hidden; else «Jeg har svart» once the form is at «Takk»
  // (a tab cannot be watched, so there at once).
  const openMarked = watched && !formShown;
  const doneMarked = !openMarked && (!watched || possible);
  const done = () => {
    if (watched && !possible && !asked) {
      setAsked(true);
      return;
    }
    work.decisionPause?.(caseId, false);
  };
  return (
    // B-26 (Jishnu, 13:39: «what does one do here»): a box that stands out, so the one thing to do now is seen.
    <div
      data-decision-pause=""
      role="group"
      aria-label={s('decisionPauseTitle')}
      style={{
        display: 'grid',
        gap: 8,
        padding: '12px 16px',
        borderRadius: tokens.borderRadiusLarge,
        border: '2px solid #7160E8',
        borderLeft: '8px solid #7160E8',
        backgroundColor: '#F1EFFD',
        boxShadow: tokens.shadow4,
        maxWidth: 640,
      }}
    >
      <strong style={{ ...typographyStyles.subtitle2 }}>{s('decisionPauseTitle')}</strong>
      <p style={{ margin: 0, ...typographyStyles.body1 }}>{s('decisionPauseText')}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {openMarked && (
          <NextMark on>
            <Button appearance="primary" onClick={() => work.decisionPause?.(caseId, true)}>
              {s('decisionPauseOpen')}
            </Button>
          </NextMark>
        )}
        <NextMark on={doneMarked}>
          <Button appearance={doneMarked ? 'primary' : 'secondary'} icon={<ArrowRight16Regular />} iconPosition="after" onClick={done} data-decision-done="">
            {asked && !possible ? s('decisionPauseDoneAgain') : s('decisionPauseDone')}
          </Button>
        </NextMark>
      </div>
      {asked && !possible && (
        <p style={{ margin: 0 }} role="status" data-decision-not-moved="">
          {s('decisionPauseNotMoved')}
        </p>
      )}
    </div>
  );
}

const VIEW_ORDER: Record<'gp' | 'dps', CaseView[]> = {
  gp: ['orientering', 'konsultasjon', 'henvisning', 'dialog', 'plan', 'oppsummering'],
  dps: ['orientering', 'vurdering', 'dialog', 'oppsummering'],
};

/**
 * 3.10.1 (batch note 9; pilot of 11 Dec): ATLAS's own way back to the case's previous page. The browser's back button
 * also steps through the form's pages, so it cannot be relied on; this always goes to the page before, as the
 * participant left it.
 */
function CaseBack({ caseId }: { caseId: CaseId }) {
  const work = useWork();
  const { s } = useLang();
  const route = useRoute();
  const status = useCaseStatus(caseId);
  const here = route.path[3] as CaseView | undefined;
  const order = VIEW_ORDER[work.viewer === 'gp' ? 'gp' : 'dps'];
  const at = here ? order.indexOf(here) : -1;
  if (at <= 0) return null;
  const phase = work.phase(caseId);
  const gp = work.gp(caseId);
  const prev = order
    .slice(0, at)
    .reverse()
    .find((v) => viewAllowed(v, work.viewer, caseId, phase, status, gp));
  if (!prev) return null;
  return (
    <Button appearance="subtle" size="small" icon={<ArrowLeft16Regular />} onClick={() => navigate(work.casePath(caseId, prev))} data-case-back={prev}>
      {s('back')}
    </Button>
  );
}

/**
 * 3.10.1 (batch notes 3 and 5; pilot of 11 Dec): «Slik gjør du det her», the page's steps in order. It names actions
 * only, never what to decide or look for, so it cannot steer an answer.
 */
function PageGuide({ caseId, wide }: { caseId: CaseId; wide: boolean }) {
  const cls = useStyles();
  const { s } = useLang();
  const work = useWork();
  const route = useRoute();
  const view = route.path[3] as CaseView | undefined;
  const phase = work.phase(caseId);
  const gp = work.viewer === 'gp';
  let keys: StringKey[] = [];
  if ((view === 'konsultasjon' || view === 'vurdering') && phase === 'uten') {
    keys = gp
      ? ['pgGpUten1', caseId === 'astrid' ? 'pgGpUten2Astrid' : 'pgGpUten2', 'pgGpUten3', 'pgUten4', 'pgUten5', 'pgUten6']
      : ['pgDpsUten1', 'pgDpsUten2', 'pgDpsUten3', 'pgUten4', 'pgUten5', 'pgUten6'];
  } else if ((view === 'konsultasjon' || view === 'vurdering') && (phase === 'atlas' || phase === 'page2')) {
    keys = ['pgAtlas1', gp ? 'pgAtlas2Gp' : 'pgAtlas2Dps', 'pgAtlas3', 'pgAtlas4', 'pgGoOn'];
  } else if (view === 'henvisning') {
    keys = ['pgRef1', 'pgRef2', 'pgRef3', 'pgRef4'];
  } else if (view === 'dialog') {
    keys = ['pgDialog1', 'pgDialog2', 'pgGoOn'];
  } else if (view === 'plan') {
    keys = ['pgPlan1', 'pgGoOn'];
  } else if (view === 'oppsummering') {
    keys = ['pgSum1', 'pgSum2', 'pgGoOn'];
  }
  if (!keys.length) return null;
  return (
    <section className={mergeClasses(cls.pg, wide && cls.pgWide)} aria-label={s('pgTitle')} data-page-guide={view}>
      <h2 className={cls.factsTitle}>{s('pgTitle')}</h2>
      <ol className={cls.pgList}>
        {keys.map((k) => (
          <li key={k}>{s(k)}</li>
        ))}
      </ol>
    </section>
  );
}
