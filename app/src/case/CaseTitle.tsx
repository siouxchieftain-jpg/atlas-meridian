import { decisionStopPossible } from '../study/decisionStop';
import { findForm } from '../study/PreviewForm';
import { Button, makeStyles, mergeClasses, tokens, typographyStyles } from '@fluentui/react-components';
import { ArrowLeft16Regular, ArrowRight16Regular, Beaker16Regular, Checkmark12Regular, Clock16Regular, Map20Regular } from '@fluentui/react-icons';
import { useRecordSeen } from './record';
import { useStudyOptional } from '../state/study';
import { navigate, useRoute } from '../router/router';
import { isSecondReferral, pastDecision, viewAllowed, type CaseView } from '../engine/flow';
import { useCaseStatus } from './useCaseStatus';
import type { StringKey } from '../i18n/strings';
import { useEffect, useState, type ReactNode } from 'react';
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
  // 3.10.3 (Jishnu, 17 Dec): the guide on the head's right edge, apart from the case's facts, on the organza.
  introGridThree: { gridTemplateColumns: 'minmax(0, 600px) minmax(240px, 400px) minmax(300px, 1fr)', justifyContent: 'stretch' },
  // The organza comes down the head's right side behind the guide, fading into the white to the left and at the foot.
  bandSide: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: '46%',
    zIndex: -1,
    backgroundImage: `linear-gradient(90deg, ${tokens.colorNeutralBackground1} 0%, rgba(255, 255, 255, 0) 38%), linear-gradient(180deg, rgba(255, 255, 255, 0) 55%, ${tokens.colorNeutralBackground1} 100%), ${guideImage}`,
    backgroundSize: 'auto, auto, cover',
    backgroundPosition: '0 0, 0 0, 30% 40%',
    backgroundRepeat: 'no-repeat',
    pointerEvents: 'none',
    '@media (forced-colors: active)': { display: 'none' },
    '@media print': { display: 'none' },
  },
  // 3.10.2 (Jishnu, 17 Dec): the guide as a card of its own, apart from the case text.
  pg: {
    minWidth: 0,
    maxWidth: '560px',
    backgroundColor: tokens.colorBrandBackground2,
    border: `1px solid ${tokens.colorBrandStroke2}`,
    borderRadius: tokens.borderRadiusXLarge,
    paddingInline: tokens.spacingHorizontalL,
    paddingBlock: tokens.spacingVerticalM,
    color: tokens.colorBrandForeground2,
    position: 'relative',
    zIndex: 1,
  },
  pgWide: {
    justifySelf: 'end',
    width: '100%',
    maxWidth: '460px',
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    backdropFilter: 'blur(6px)',
    boxShadow: tokens.shadow8,
  },
  pgHead: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, marginBlockEnd: tokens.spacingVerticalS },
  pgIcon: { display: 'inline-flex', color: tokens.colorBrandForeground1 },
  pgTitle: { ...typographyStyles.subtitle2, margin: 0, color: tokens.colorNeutralForeground1 },
  pgCount: { ...typographyStyles.caption1, marginInlineStart: 'auto', color: tokens.colorBrandForeground2 },
  pgList: { margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '4px', ...typographyStyles.body2 },
  pgStep: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'flex-start', paddingBlock: '3px', color: tokens.colorNeutralForeground1 },
  pgDone: { color: tokens.colorNeutralForeground3, textDecorationLine: 'line-through' },
  pgNow: {
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorBrandStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
    paddingInline: tokens.spacingHorizontalS,
    paddingBlock: tokens.spacingVerticalXS,
    marginInline: `calc(-1 * ${tokens.spacingHorizontalS})`,
  },
  pgNum: {
    width: '20px',
    height: '20px',
    flex: 'none',
    borderRadius: '50%',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    ...typographyStyles.caption1Strong,
    border: `1px solid ${tokens.colorBrandStroke1}`,
    color: tokens.colorBrandForeground1,
    marginBlockStart: '1px',
  },
  pgNumDone: { backgroundColor: tokens.colorBrandBackground, border: 'none', color: tokens.colorNeutralForegroundOnBrand },
  pgNumNow: { backgroundColor: tokens.colorBrandBackground, border: 'none', color: tokens.colorNeutralForegroundOnBrand },
  pgNowLabel: { fontWeight: tokens.fontWeightSemibold },
  srOnly: { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' },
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
  const guideKeys = usePageGuideKeys(caseId);
  // The guide takes a third column only when it shows and there is room for it.
  const threeCols = gridWidth >= 1300 && guideKeys.length > 0;
  return (
    <section className={mergeClasses(cls.card, intro && cls.intro)} aria-label={s('patientLabel')} data-case-head={intro ? caseId : undefined}>
      {intro && <div className={mergeClasses(cls.band, CUT[caseId]?.mirror && cls.mirror)} style={{ backgroundPosition: `0 0, ${CUT[caseId]?.at ?? 'center 42%'}` }} aria-hidden="true" data-case-band={caseId} />}
      {intro && threeCols && <div className={cls.bandSide} aria-hidden="true" data-case-band-side="" />}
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
        <div ref={gridRef} className={mergeClasses(cls.introGrid, wide && cls.introGridWide, threeCols && cls.introGridThree)}>
          <div className={cls.introText}>
            <CaseIntroText caseId={caseId} />
            {work.mode === 'study' && work.phase(caseId) !== 'briefing' && <CaseRemaining caseId={caseId} role={work.viewer} phase={work.phase(caseId)} />}
            {work.mode === 'study' && work.phase(caseId) === 'page2' && !browseFlag() && !work.formSent(caseId) && <DecisionPauseCard caseId={caseId} />}
          </div>
          <CaseFacts caseId={caseId} wide={wide} />
          <PageGuide caseId={caseId} keys={guideKeys} wide={wide && threeCols} />
        </div>
      ) : (
        <>
          {/* Where the case stands, while it is not done (3.8, F107): the study only, never on the briefing (its button says it). */}
          {work.mode === 'study' && work.phase(caseId) !== 'briefing' && <CaseRemaining caseId={caseId} role={work.viewer} phase={work.phase(caseId)} />}
          {work.mode === 'study' && work.phase(caseId) === 'page2' && !browseFlag() && !work.formSent(caseId) && <DecisionPauseCard caseId={caseId} />}
          <PageGuide caseId={caseId} keys={guideKeys} wide={false} />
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
  const cls = useStyles();
  const { s } = useLang();
  const work = useWork();
  const host = useFormHostOptional();
  const form = host?.form?.caseId === caseId ? host.form : undefined;
  const watched = form?.route === 'panel' || form?.route === 'preview';
  const possible = !!form && decisionStopPossible({ route: form.route, pageIndex: form.pageIndex, pageChanges: form.pageChanges, midAt: form.midAt }, findForm(form.formKey));
  // 3.10.9 (live test 17 Dec, «where do they click»): the three things to do, in order, with the one to do now marked.
  // A form in a new tab cannot be watched, so there the steps stand without «Nå».
  const moves = form && form.midAt !== undefined ? form.pageChanges - form.midAt : 0;
  const now = !watched ? -1 : possible ? 2 : moves >= 1 ? 1 : 0;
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
      <ol className={cls.pgList} data-decision-steps={now}>
        {(['decisionStep1', 'decisionStep2', 'decisionStep3'] as const).map((k, i) => {
          const isNow = i === now;
          const isDone = now > i;
          return (
            <li key={k} className={mergeClasses(cls.pgStep, isDone && cls.pgDone, isNow && cls.pgNow)} aria-current={isNow ? 'step' : undefined} data-decision-step={isNow ? 'now' : isDone ? 'done' : 'todo'}>
              <span className={mergeClasses(cls.pgNum, isDone && cls.pgNumDone, isNow && cls.pgNumNow)} aria-hidden="true">
                {isDone ? <Checkmark12Regular /> : i + 1}
              </span>
              <span>
                {isNow && <span className={cls.pgNowLabel}>{s('nowLabel')}: </span>}
                {s(k)}
                {isDone && <span className={cls.srOnly}> ({s('pgStepDone')})</span>}
              </span>
            </li>
          );
        })}
      </ol>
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

/** The pages a participant has opened in this case, in order (this browser tab only). */
function visitedKey(caseId: CaseId) {
  // Under «atlas.study», so «Start på nytt» and «Nullstill» clear it with the rest of the study.
  return `atlas.study.visited.${caseId}`;
}
function readVisited(caseId: CaseId): CaseView[] {
  try {
    const v = JSON.parse(window.sessionStorage.getItem(visitedKey(caseId)) ?? '[]');
    return Array.isArray(v) ? (v as CaseView[]) : [];
  } catch {
    return [];
  }
}
function writeVisited(caseId: CaseId, list: CaseView[]) {
  try {
    window.sessionStorage.setItem(visitedKey(caseId), JSON.stringify(list.slice(-20)));
  } catch {
    /* storage may be off; the button then falls back to the fixed order */
  }
}

/**
 * 3.10.1 (batch note 9; pilot of 11 Dec): ATLAS's own way back to the case's previous page. The browser's back button
 * also steps through the form's pages, so it cannot be relied on. Review of 17 Dec: it follows the pages the
 * participant actually opened, and once the questions on the decision are answered («Jeg har svart») it never leads
 * back to the decision's own page, so a decision cannot be changed after the form recorded it.
 */
function CaseBack({ caseId }: { caseId: CaseId }) {
  const work = useWork();
  const { s } = useLang();
  const route = useRoute();
  const status = useCaseStatus(caseId);
  const here = route.path[3] as CaseView | undefined;
  useEffect(() => {
    if (!here) return;
    const list = readVisited(caseId);
    if (list[list.length - 1] === here) return;
    writeVisited(caseId, [...list.filter((v) => v !== here), here]);
  }, [caseId, here]);
  if (!here || here === 'orientering') return null;
  const phase = work.phase(caseId);
  const gp = work.gp(caseId);
  const role = work.viewer === 'gp' ? 'gp' : 'dps';
  const afterDecision = pastDecision(phase);
  const second = isSecondReferral(caseId, gp);
  const ok = (v: CaseView) => {
    if (v === here) return false;
    if (!viewAllowed(v, work.viewer, caseId, phase, status, gp)) return false;
    if (afterDecision && (v === 'konsultasjon' || v === 'vurdering' || v === 'orientering')) return false;
    if (afterDecision && v === 'henvisning' && !second) return false;
    return true;
  };
  const visited = readVisited(caseId).filter((v) => v !== here);
  let prev = [...visited].reverse().find(ok);
  if (!prev) {
    const order = VIEW_ORDER[role];
    const at = order.indexOf(here);
    prev = at > 0 ? order.slice(0, at).reverse().find(ok) : undefined;
  }
  if (!prev) return null;
  return (
    <Button
      appearance="subtle"
      size="small"
      icon={<ArrowLeft16Regular />}
      onClick={() => {
        // Step back through the list: the page left behind drops off, so «Tilbake» never swings between two pages.
        const list = readVisited(caseId);
        const i = list.lastIndexOf(prev);
        writeVisited(caseId, i >= 0 ? list.slice(0, i + 1) : list);
        navigate(work.casePath(caseId, prev));
      }}
      data-case-back={prev}
      aria-label={s('backInCase')}
    >
      {s('back')}
    </Button>
  );
}

/**
 * 3.10.1 (batch notes 3 and 5; pilot of 11 Dec): «Slik gjør du det her», the page's steps in order. It names actions
 * only, never what to decide or look for, so it cannot steer an answer. Review of 17 Dec: every step is worded so it
 * is true for each case, role, decision and form route on that page.
 */
export function usePageGuideKeys(caseId: CaseId): StringKey[] {
  const work = useWork();
  const route = useRoute();
  if (work.mode !== 'study') return [];
  const view = route.path[3] as CaseView | undefined;
  const phase = work.phase(caseId);
  const gpRole = work.viewer === 'gp';
  const gp = work.gp(caseId);
  // 3.10.9: while the questions on the decision are asked, their card is the guide; a second list would compete with it.
  if (phase === 'page2' && !work.formSent(caseId) && !browseFlag()) return [];
  if ((view === 'konsultasjon' || view === 'vurdering') && phase === 'uten') {
    if (gpRole) {
      const read: StringKey = caseId === 'astrid' ? 'pgGpUten2Astrid' : caseId === 'erlend' ? 'pgGpUten2Erlend' : 'pgGpUten2';
      return ['pgGpUten1', read, 'pgGpUten3', 'pgUten4', 'pgUten5', caseId === 'erlend' ? 'pgUten6Erlend' : 'pgUten6'];
    }
    return caseId === 'astrid'
      ? ['pgDpsUten1', 'pgDpsUten2Astrid', 'pgUten4', 'pgUten5', 'pgUten6']
      : ['pgDpsUten1', 'pgDpsUten2', 'pgDpsUten3', 'pgUten4', 'pgUten5', 'pgUten6'];
  }
  if ((view === 'konsultasjon' || view === 'vurdering') && (phase === 'atlas' || phase === 'page2')) {
    if (caseId === 'astrid') return ['pgAtlas1', gpRole ? 'pgAtlas2Astrid' : 'pgAtlas2AstridDps', 'pgFollowMark'];
    if (caseId === 'erlend' && gpRole) return ['pgAtlas1', 'pgFollowMark'];
    return ['pgAtlas1', 'pgAtlas2', 'pgFollowMark'];
  }
  if (view === 'henvisning') {
    const second = isSecondReferral(caseId, gp);
    const status = second ? gp.secondReferral : gp.referral;
    if (status === 'sent' || status === 'draft') return ['pgRefDone', 'pgFollowMark'];
    return second ? ['pgRef1', 'pgRef3', 'pgFollowMark'] : ['pgRef1', 'pgRef2', 'pgRef3', 'pgFollowMark'];
  }
  if (view === 'dialog') return ['pgDialog1', 'pgDialog2', 'pgDialog3'];
  if (view === 'plan') return ['pgPlan1', 'pgFollowMark'];
  if (view === 'oppsummering') return ['pgSum1', 'pgSum2', 'pgFollowMark'];
  return [];
}

function PageGuide({ caseId, keys, wide }: { caseId: CaseId; keys: StringKey[]; wide: boolean }) {
  const cls = useStyles();
  const { s } = useLang();
  const work = useWork();
  const study = useStudyOptional();
  const host = useFormHostOptional();
  const seen = useRecordSeen(caseId);
  if (!keys.length) return null;
  // 3.10.2: before ATLAS the guide follows the participant. A step ATLAS can see is done when it sees it; a step it
  // cannot see (reading) counts as done once a later step is. Elsewhere the steps are shown without a «Nå».
  const tracked = work.phase(caseId) === 'uten';
  const form = host?.form?.caseId === caseId ? host.form : undefined;
  const page1 = (study?.state.page1 as Partial<Record<string, boolean>> | undefined)?.[caseId] === true;
  const observed = keys.map((k): boolean | undefined => {
    // Opening the medicines or the history means «Om saken» is behind the participant.
    if (k === 'pgGpUten1') return work.viewer === 'gp' && seen.length > 1 ? true : undefined;
    if (k === 'pgGpUten2' || k === 'pgGpUten2Astrid' || k === 'pgGpUten2Erlend') return work.viewer === 'gp' ? seen.length >= 3 : undefined;
    if (k === 'pgUten4') return page1 || (form?.pageChanges ?? 0) > 0;
    if (k === 'pgUten5') return page1;
    return undefined;
  });
  // Only a step ATLAS cannot see is ticked on the strength of a later one; a step it can see is ticked only when seen.
  const lastSeen = observed.lastIndexOf(true);
  const done = observed.map((o, i) => o === true || (o === undefined && i < lastSeen));
  const current = tracked ? done.findIndex((d, i) => !d && i > lastSeen) : -1;
  return (
    <section className={mergeClasses(cls.pg, wide && cls.pgWide)} aria-label={s('pgTitle')} data-page-guide="">
      <div className={cls.pgHead}>
        <span className={cls.pgIcon} aria-hidden="true">
          <Map20Regular />
        </span>
        <h2 className={cls.pgTitle}>{s('pgTitle')}</h2>
        {tracked && current >= 0 && <span className={cls.pgCount}>{s('pgStepOf', { n: String(current + 1), total: String(keys.length) })}</span>}
      </div>
      <ol className={cls.pgList}>
        {keys.map((k, i) => {
          const isDone = tracked && done[i];
          const isNow = i === current;
          return (
            <li key={k} className={mergeClasses(cls.pgStep, isDone && cls.pgDone, isNow && cls.pgNow)} aria-current={isNow ? 'step' : undefined} data-pg-step={isNow ? 'now' : isDone ? 'done' : 'todo'}>
              <span className={mergeClasses(cls.pgNum, isDone && cls.pgNumDone, isNow && cls.pgNumNow)} aria-hidden="true">
                {isDone ? <Checkmark12Regular /> : i + 1}
              </span>
              <span>
                {isNow && <span className={cls.pgNowLabel}>{s('nowLabel')}: </span>}
                {s(k)}
                {isDone && <span className={cls.srOnly}> ({s('pgStepDone')})</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
