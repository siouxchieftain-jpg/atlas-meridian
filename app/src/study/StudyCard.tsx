import { Button, makeStyles, mergeClasses, tokens, typographyStyles } from '@fluentui/react-components';
import {
  ArrowRight20Regular,
  CalendarLtr16Regular,
  CheckmarkCircle16Regular,
  CheckmarkCircle20Filled,
  Clock16Regular,
  Document16Regular,
  Eye16Regular,
  LockClosed16Regular,
  Map16Regular,
  TextNumberListLtr16Regular,
} from '@fluentui/react-icons';
import { useId, type ReactNode } from 'react';
import type { Role } from '../content/types';
import { cases } from '../content';
import { formatDayMonth, useLang } from '../i18n/i18n';
import { navigate } from '../router/router';
import { useStudy } from '../state/study';
import { GuideImage, SheenButton, SrOnly, guideCardSurface } from '../patterns/basics';
import { guide } from '../theme/constants';
import { useStudyController } from './controller';
import { caseInProgress, coreOf, currentCase, partTwoLabel } from './parts';

/**
 * Where the participant is in the study, said once for the two places that say it: the start page's greeting (with
 * «Gå til timelisten» after the tour) and the study card beside the list (with «Åpne saken»). One state, two places,
 * so the two never disagree.
 */
export interface StudyStep {
  kind: 'tour' | 'tourGoOn' | 'case' | 'end';
  eyebrow: string;
  title: string;
  /** The line with a calendar or a lock: when and what, or what opens later. */
  meta?: { icon: 'when' | 'lock'; text: string };
  text?: string;
}

export function useStudyStep(): StudyStep {
  const { s, t, lang } = useLang();
  const study = useStudy();
  const role: Role = study.role ?? 'gp';
  const st = study.state;
  const current = currentCase(st);
  if (!st.tour.done) {
    return {
      kind: st.tour.started ? 'tourGoOn' : 'tour',
      eyebrow: s('studyCardEyebrow', { n: 1, title: s('partIntro') }),
      title: st.tour.started ? s('studyCardTourGoOnTitle') : s('studyCardTourTitle'),
      text: s(role === 'gp' ? 'studyCardTourTextGp' : 'studyCardTourTextDps'),
      meta: { icon: 'lock', text: s(role === 'gp' ? 'studyCardLockedGp' : 'studyCardLockedDps') },
    };
  }
  if (current) {
    const n = coreOf(st).indexOf(current) + 1;
    const total = coreOf(st).length;
    const c = cases[current];
    const name = c.patient.name;
    const briefing = role === 'gp' ? c.gp.briefing : c.dps!.briefing;
    // «Omtrent 10 minutter» inside a sentence: the case's time, said apart from the visit, so it never reads as the
    // length of the consultation.
    const duration = t(briefing.time);
    return {
      kind: 'case',
      eyebrow: s('studyCardEyebrow', { n: 2, title: s(partTwoLabel(role)) }),
      title: caseInProgress(st, current) ? s('studyCardResumeTitle', { n, name }) : s('guideCaseOf', { n, total, name }),
      text: caseInProgress(st, current)
        ? s('studyCardResumeText')
        : s('studyCardCaseText', { duration: duration.charAt(0).toLocaleLowerCase(lang) + duration.slice(1) }),
      meta: {
        icon: 'when',
        text:
          role === 'gp'
            ? s('studyCardMetaGp', { time: c.gp.timeliste.time, visit: t(c.gp.timeliste.visit) })
            : s('studyCardMetaDps', { date: formatDayMonth(c.dps!.queue.received, lang) }),
      },
    };
  }
  return {
    kind: 'end',
    eyebrow: s('studyCardEyebrow', { n: 3, title: s('partEnd') }),
    title: s('guideAllDoneTitle'),
    text: s('studyCardDoneText'),
  };
}

const useStyles = makeStyles({
  // The study card beside the list (boards 4a and 4b): a guide card, the role's wave fading in from the top, the
  // study's next step with its one sheen action, and the three cases.
  card: {
    ...guideCardSurface,
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    paddingInline: '20px',
    paddingBlockStart: '76px',
    paddingBlockEnd: '20px',
    boxShadow: tokens.shadow2,
  },
  // The band ends above the eyebrow: text never sits on the artwork (G-35).
  band: { height: '72px' },
  eyebrow: { ...typographyStyles.caption1Strong, margin: 0, color: guide.ink },
  title: { ...typographyStyles.subtitle1, margin: 0, color: tokens.colorNeutralForeground1 },
  text: { ...typographyStyles.body1, margin: 0, color: tokens.colorNeutralForeground2 },
  meta: { display: 'flex', alignItems: 'flex-start', gap: '6px', ...typographyStyles.body1, margin: 0, color: tokens.colorNeutralForeground2 },
  metaIcon: { flexShrink: 0, marginTop: '2px', color: guide.ink, display: 'inline-flex' },
  start: { alignSelf: 'flex-start', maxWidth: '100%', height: 'auto', minHeight: '40px', whiteSpace: 'normal', textAlign: 'start' },
  tourLink: {
    alignSelf: 'flex-start',
    minWidth: 0,
    height: 'auto',
    minHeight: '24px',
    paddingInline: 0,
    ...typographyStyles.body1Strong,
    color: guide.ink,
    ':hover': { color: guide.ink, textDecoration: 'underline' },
    ':hover:active': { color: guide.ink },
  },
  // The three cases, drawn as the header's steps (3.4): the number in a ring, a tick when done, the current one in coral
  // with «Nå». Words carry the state («Nå», «Ferdig»); the ring is the picture of it.
  cases: {
    listStyle: 'none',
    margin: 0,
    paddingBlockStart: '12px',
    paddingInline: 0,
    borderTop: `1px solid ${guide.track}`,
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  // The same three cases in a row, in the start page's greeting.
  casesRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: '20px', rowGap: '8px', paddingBlockStart: 0, borderTop: 'none' },
  caseRow: { display: 'flex', alignItems: 'center', gap: '8px', ...typographyStyles.body1, color: tokens.colorNeutralForeground2 },
  caseNow: { ...typographyStyles.body1Strong, color: tokens.colorNeutralForeground1 },
  marker: {
    flex: '0 0 22px',
    width: '22px',
    height: '22px',
    borderRadius: tokens.borderRadiusCircular,
    boxSizing: 'border-box',
    border: `1px solid ${tokens.colorNeutralStrokeAccessible}`,
    backgroundColor: tokens.colorNeutralBackground1,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    ...typographyStyles.caption1Strong,
    color: tokens.colorNeutralForeground2,
    fontVariantNumeric: 'tabular-nums',
    '@media (forced-colors: active)': { border: '1px solid CanvasText' },
  },
  markerNow: {
    border: `2px solid ${guide.coral}`,
    backgroundColor: guide.peach,
    color: guide.ink,
    '@media (forced-colors: active)': { border: '2px solid Highlight' },
  },
  markerDone: { border: 'none', backgroundColor: 'transparent', color: guide.ink },
  caseName: { flex: '1 1 auto', minWidth: 0 },
  caseNameRow: { flex: '0 1 auto' },
  caseStatus: { ...typographyStyles.caption1Strong, color: guide.ink },
  caseStatusDone: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground2 },
  // 3.9.5 (ruling B-21, mock K): beside the list, the card says how a case runs; the case starts from its own card.
  guideTitle: { ...typographyStyles.subtitle1, margin: 0, color: tokens.colorNeutralForeground1 },
  chipRow: { display: 'flex', flexWrap: 'wrap', gap: '8px' },
  chip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    minHeight: '24px',
    paddingInline: '8px',
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke1}`,
    ...typographyStyles.caption1,
    color: tokens.colorNeutralForeground2,
  },
  label: { ...typographyStyles.caption1Strong, margin: 0, color: tokens.colorNeutralForeground2 },
  steps: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' },
  step: { position: 'relative', display: 'grid', gridTemplateColumns: '24px minmax(0, 1fr)', columnGap: '12px', paddingBlockEnd: '16px', ':last-child': { paddingBlockEnd: 0 } },
  // The line between two steps' nodes: one pixel, neutral.
  stepLine: { position: 'absolute', insetInlineStart: '11.5px', top: '24px', bottom: 0, width: '1px', backgroundColor: tokens.colorNeutralStroke1 },
  node: {
    width: '24px',
    height: '24px',
    boxSizing: 'border-box',
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke1}`,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: tokens.colorNeutralForeground2,
  },
  stepTitle: { display: 'block', ...typographyStyles.body1Strong, color: tokens.colorNeutralForeground1, marginBlockStart: '2px' },
  stepText: { display: 'block', ...typographyStyles.body1, color: tokens.colorNeutralForeground2 },
  // The cases in a white panel on the card's wash (acrylic): the same list as the steps above, one row each.
  listPanel: {
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    backdropFilter: 'blur(24px)',
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
    '@media (forced-colors: active)': { backgroundColor: 'Canvas', border: '1px solid CanvasText' },
  },
  listLabel: { ...typographyStyles.caption1Strong, margin: 0, color: tokens.colorNeutralForeground2, paddingInline: '16px', paddingBlockStart: '12px', paddingBlockEnd: '4px' },
  panelCases: { listStyle: 'none', margin: 0, padding: 0 },
  panelRow: {
    minHeight: '40px',
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    paddingInline: '16px',
    ...typographyStyles.body1,
    color: tokens.colorNeutralForeground2,
    '& + &': { borderTop: `1px solid ${tokens.colorNeutralStroke3}` },
  },
  panelRowNow: { ...typographyStyles.body1Strong, color: tokens.colorNeutralForeground1 },
  num: {
    flex: '0 0 20px',
    width: '20px',
    height: '20px',
    borderRadius: tokens.borderRadiusCircular,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    ...typographyStyles.caption1Strong,
    backgroundColor: tokens.colorNeutralBackground4,
    color: tokens.colorNeutralForeground2,
    fontVariantNumeric: 'tabular-nums',
    '@media (forced-colors: active)': { border: '1px solid CanvasText' },
  },
  numNow: { backgroundColor: tokens.colorBrandBackground, color: tokens.colorNeutralForegroundOnBrand },
  numDone: { backgroundColor: 'transparent', color: tokens.colorNeutralForeground2 },
  nowPill: {
    ...typographyStyles.caption2Strong,
    paddingInline: '8px',
    paddingBlock: '2px',
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: tokens.colorBrandBackground2,
    color: tokens.colorBrandForeground2,
  },
  rowIcon: { display: 'inline-flex', color: tokens.colorNeutralForeground3 },
});

/** The study step's line with its calendar (when: Meridian keeps the clock for deadlines) or its lock. */
export function StudyMeta({ meta, className }: { meta: StudyStep['meta']; className?: string }) {
  const cls = useStyles();
  if (!meta) return null;
  return (
    <p className={mergeClasses(cls.meta, className)}>
      <span className={cls.metaIcon} aria-hidden="true">
        {meta.icon === 'lock' ? <LockClosed16Regular /> : <CalendarLtr16Regular />}
      </span>
      {meta.text}
    </p>
  );
}

/**
 * The study card beside the list: the next step with its one sheen action, which opens the case here (the start page's
 * greeting leads to the list instead), and the three cases.
 */
export function StudyCard({ onStartTour, tourOpen }: { onStartTour: () => void; tourOpen?: boolean }) {
  const cls = useStyles();
  const { s } = useLang();
  const study = useStudy();
  const ctl = useStudyController();
  const step = useStudyStep();
  const titleId = useId();
  const st = study.state;
  let action: ReactNode;
  if (step.kind === 'tour') {
    action = (
      <SheenButton mark={!tourOpen} className={cls.start} icon={<ArrowRight20Regular />} iconPosition="after" onClick={onStartTour} data-start-tour="">
        {s('studyCardStartTour')}
      </SheenButton>
    );
  } else if (step.kind === 'tourGoOn') {
    action = (
      <SheenButton mark className={cls.start} icon={<ArrowRight20Regular />} iconPosition="after" onClick={() => navigate('/studie/omvisning')}>
        {s('studyCardTourGoOn')}
      </SheenButton>
    );
  } else {
    const atHelhet = st.furthest === 'helhet';
    action = (
      <SheenButton mark className={cls.start} icon={<ArrowRight20Regular />} iconPosition="after" onClick={() => (atHelhet ? ctl.goToStep('helhet') : navigate(ctl.currentPath()))}>
        {atHelhet ? s('studyCardToEnd') : s('continue')}
      </SheenButton>
    );
  }
  if (step.kind === 'case') return <CaseGuide titleId={titleId} />;
  return (
    <section className={cls.card} aria-labelledby={titleId} data-study-card="" data-guide-card="">
      <GuideImage variant="band" className={cls.band} />
      <p className={cls.eyebrow}>{step.eyebrow}</p>
      <h2 id={titleId} className={cls.title}>
        {step.title}
      </h2>
      {step.text && <p className={cls.text}>{step.text}</p>}
      <StudyMeta meta={step.meta} />
      {action}
      <StudyCases />
      {st.tour.done && (
        <Button appearance="transparent" className={cls.tourLink} icon={<Map16Regular />} onClick={() => navigate('/studie/omvisning?igjen')}>
          {s('guideTourAgain')}
        </Button>
      )}
    </section>
  );
}

/**
 * 3.9.5 (ruling B-21, mock K): the card beside the list while the cases run. It says how a case runs, in three steps, and
 * where the participant is; each case starts from its own card in the list, so this card has no button.
 */
function CaseGuide({ titleId }: { titleId: string }) {
  const cls = useStyles();
  const { s } = useLang();
  const study = useStudy();
  const role: Role = study.role ?? 'gp';
  const st = study.state;
  const current = currentCase(st);
  const gp = role === 'gp';
  const steps: [ReactNode, string, string][] = [
    [<Document16Regular key="d" />, s('guideStepReadTitle'), s('guideStepReadText')],
    [<Eye16Regular key="e" />, s('guideStepAtlasTitle'), s('guideStepAtlasText')],
    [<CheckmarkCircle16Regular key="c" />, s(gp ? 'guideStepDecideGp' : 'guideStepDecideDps'), s('guideStepDecideText')],
  ];
  return (
    <section className={cls.card} aria-labelledby={titleId} data-study-card="" data-guide-card="" data-case-guide="">
      <GuideImage variant="band" className={cls.band} />
      <h2 id={titleId} className={cls.guideTitle}>
        {s(gp ? 'guideCasesTitleGp' : 'guideCasesTitleDps')}
      </h2>
      <div className={cls.chipRow}>
        <span className={cls.chip}>
          <Clock16Regular aria-hidden="true" />
          {s(gp ? 'guideTimeGp' : 'guideTimeDps')}
        </span>
        <span className={cls.chip}>
          <TextNumberListLtr16Regular aria-hidden="true" />
          {s('guideInOrder')}
        </span>
      </div>
      <h3 className={cls.label}>{s('guideStepsLabel')}</h3>
      <ol className={cls.steps}>
        {steps.map(([icon, title, text], i) => (
          <li key={title} className={cls.step}>
            {i < steps.length - 1 && <span className={cls.stepLine} aria-hidden="true" />}
            <span className={cls.node} aria-hidden="true">
              {icon}
            </span>
            <span>
              <span className={cls.stepTitle}>{title}</span>
              <span className={cls.stepText}>{text}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className={cls.listPanel}>
        <h3 className={cls.listLabel} id={`${titleId}-list`}>
          {s(gp ? 'guideListGp' : 'guideListDps')}
        </h3>
        <ol className={cls.panelCases} aria-labelledby={`${titleId}-list`} data-study-cases="">
          {coreOf(st).map((c, i) => {
            const done = st.phase[c] === 'done';
            const now = c === current;
            return (
              <li key={c} className={mergeClasses(cls.panelRow, now && cls.panelRowNow)} aria-current={now ? 'step' : undefined} data-study-case={c}>
                <span className={mergeClasses(cls.num, now && cls.numNow, done && cls.numDone)} aria-hidden="true">
                  {done ? <CheckmarkCircle20Filled /> : i + 1}
                </span>
                <span className={cls.caseName}>
                  <SrOnly>{`${s('listCaseTag', { n: i + 1 })}: `}</SrOnly>
                  {cases[c].patient.name}
                </span>
                {now && <span className={cls.nowPill}>{s('guideNow')}</span>}
                {done && <span className={cls.caseStatusDone}>{s('chipDone')}</span>}
                {!now && !done && (
                  <span className={cls.rowIcon}>
                    <LockClosed16Regular aria-hidden="true" />
                    <SrOnly>{s('guideLocked')}</SrOnly>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <Button appearance="transparent" className={cls.tourLink} icon={<Map16Regular />} onClick={() => navigate('/studie/omvisning?igjen')}>
        {s('guideTourAgain')}
      </Button>
    </section>
  );
}

/**
 * The three cases and where the participant is: «Nå» on the current one after the tour, a tick and «Ferdig» on each one
 * done. Before the tour the rings are plain: the lock is said once, in the step's own line. `row` lays them out side by
 * side, as in the start page's greeting, where a visible label names the list (`labelledBy`).
 */
export function StudyCases({ row, labelledBy }: { row?: boolean; labelledBy?: string }) {
  const cls = useStyles();
  const { s } = useLang();
  const study = useStudy();
  const st = study.state;
  const current = st.tour.done ? currentCase(st) : undefined;
  return (
    <ol
      className={mergeClasses(cls.cases, row && cls.casesRow)}
      aria-label={labelledBy ? undefined : s('guideCasesLabel')}
      aria-labelledby={labelledBy}
      data-study-cases=""
    >
      {coreOf(st).map((c, i) => {
        const done = st.phase[c] === 'done';
        const now = c === current;
        return (
          <li key={c} className={mergeClasses(cls.caseRow, now && cls.caseNow)} aria-current={now ? 'step' : undefined} data-study-case={c}>
            <span className={mergeClasses(cls.marker, now && cls.markerNow, done && cls.markerDone)} aria-hidden="true">
              {done ? <CheckmarkCircle20Filled /> : i + 1}
            </span>
            <span className={mergeClasses(cls.caseName, row && cls.caseNameRow)}>
              <SrOnly>{`${s('listCaseTag', { n: i + 1 })}: `}</SrOnly>
              {cases[c].patient.name}
            </span>
            {now && <span className={cls.caseStatus}>{s('guideNow')}</span>}
            {done && <span className={cls.caseStatusDone}>{s('chipDone')}</span>}
          </li>
        );
      })}
    </ol>
  );
}
