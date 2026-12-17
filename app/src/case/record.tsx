import {
  Button,
  makeStyles,
  mergeClasses,
  tokens,
  typographyStyles,
} from '@fluentui/react-components';
import { Checkmark12Regular, ChevronDown16Regular, ChevronRight16Regular, Eye16Regular, History20Regular, Note20Regular, Pill20Regular } from '@fluentui/react-icons';
import { useEffect, useId, useState, type ReactNode } from 'react';
import type { CaseContent, PreviousReferral } from '../content/types';
import { formatDate, useLang } from '../i18n/i18n';
import { Panel, ProvenanceChip, StatusChip } from '../patterns/basics';

const useStyles = makeStyles({
  profile: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  pRow: { display: 'flex', flexDirection: 'column', gap: '2px' },
  pLabelRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalXS, flexWrap: 'wrap' },
  pLabel: { ...typographyStyles.caption1Strong, color: tokens.colorNeutralForeground2 },
  pValue: { ...typographyStyles.body1, margin: 0 },
  mono: { ...typographyStyles.caption1, fontFamily: tokens.fontFamilyMonospace },
  context: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground3, margin: 0 },
  tabsWrap: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, minWidth: 0 },
  tabs: { flexWrap: 'wrap' },
  self: {
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    paddingInline: tokens.spacingHorizontalM,
    paddingBlock: tokens.spacingVerticalS,
  },
  selfHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  selfTitle: { ...typographyStyles.body1Strong, display: 'inline-flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  // B-26: question and answer as two columns in the profile's column, the answer next to its question, not at a far edge.
  selfList: { margin: `${tokens.spacingVerticalS} 0 0`, display: 'flex', flexDirection: 'column' },
  selfRow: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)',
    columnGap: tokens.spacingHorizontalL,
    paddingBlock: tokens.spacingVerticalXS,
    borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
    ...typographyStyles.body1,
    // Check 31: on a phone the answer goes under its question, not into a narrow column.
    '@media only screen and (max-width: 479px)': { gridTemplateColumns: '1fr' },
  },
  selfA: { ...typographyStyles.body1Strong, textAlign: 'start' },
  // B-26: label and value rows, as on the DPS page's referral (label column, then the text).
  pList: { margin: 0, display: 'flex', flexDirection: 'column' },
  pGridRow: {
    display: 'grid',
    gridTemplateColumns: 'minmax(120px, 34%) minmax(0, 1fr)',
    columnGap: tokens.spacingHorizontalL,
    paddingBlock: tokens.spacingVerticalS,
    '& + &': { borderTop: `1px solid ${tokens.colorNeutralStroke2}` },
    '@media only screen and (max-width: 479px)': { gridTemplateColumns: '1fr' },
  },
  pLabelCol: { margin: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px' },
  pValueCol: { margin: 0, minWidth: 0 },
  // B-26: two columns of equal weight, side by side when there is room for both.
  workspace: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))',
    gap: '8px',
    alignItems: 'start',
    minWidth: 0,
  },
  workCol: { display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 },
  noteHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  noteTitle: { ...typographyStyles.subtitle2, margin: 0 },
  noteText: {
    ...typographyStyles.body1,
    whiteSpace: 'pre-line',
    margin: 0,
    paddingInline: tokens.spacingHorizontalM,
    paddingBlock: tokens.spacingVerticalM,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
  },
  table: { width: '100%', borderCollapse: 'collapse', ...typographyStyles.body1 },
  th: { textAlign: 'start', ...typographyStyles.caption1Strong, color: tokens.colorNeutralForeground2, paddingBlock: tokens.spacingVerticalXS, borderBottom: `1px solid ${tokens.colorNeutralStroke2}` },
  td: { paddingBlock: tokens.spacingVerticalS, borderBottom: `1px solid ${tokens.colorNeutralStroke3}`, verticalAlign: 'top', paddingInlineEnd: tokens.spacingHorizontalM },
  tableWrap: { overflowX: 'auto' },
  hist: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' },
  histItem: {
    display: 'grid',
    gridTemplateColumns: 'minmax(110px, max-content) 1fr',
    columnGap: tokens.spacingHorizontalL,
    paddingBlock: tokens.spacingVerticalS,
    borderBottom: `1px solid ${tokens.colorNeutralStroke3}`,
    ...typographyStyles.body1,
    '@media only screen and (max-width: 479px)': { gridTemplateColumns: '1fr' },
  },
  histDate: { color: tokens.colorNeutralForeground3, fontVariantNumeric: 'tabular-nums' },
  prev: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  prevMeta: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground3, display: 'flex', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  prevText: { ...typographyStyles.body1, margin: 0 },
  prevNote: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground3, margin: 0 },
});

/**
 * B-26: the profile as label and value rows, as the referral and the note were shown side by side on the DPS page
 * (Jishnu: «i think we had it like this once»), with the self-report under it in the same column.
 */
export function ProfileRail({ content, selfReportOpen }: { content: CaseContent; /** Set: the self-report sits here, under the profile. */ selfReportOpen?: boolean }) {
  const cls = useStyles();
  const { s, t } = useLang();
  return (
    <Panel aria-label={s('profile')}>
      <div className={cls.profile}>
        <h2 style={{ ...typographyStyles.subtitle2, margin: 0 }}>{s('profile')}</h2>
        <dl className={cls.pList}>
          <div className={cls.pGridRow}>
            <dt className={cls.pLabelCol}>
              <span className={cls.pLabel}>{s('fnr')}</span>
              <ProvenanceChip source="record" />
            </dt>
            <dd className={cls.pValueCol}>
              <span className={cls.mono}>{content.patient.fnr}</span>
            </dd>
          </div>
          {content.gp.profile.map((row, i) => (
            <div key={i} className={cls.pGridRow}>
              <dt className={cls.pLabelCol}>
                <span className={cls.pLabel}>{t(row.label)}</span>
                <ProvenanceChip source={row.source} />
              </dt>
              <dd className={cls.pValueCol}>
                <p className={cls.pValue}>{t(row.value)}</p>
              </dd>
            </div>
          ))}
        </dl>
        <p className={cls.context}>{s('profileContext')}</p>
        {selfReportOpen !== undefined && <SelfReport content={content} defaultOpen={selfReportOpen} />}
      </div>
    </Panel>
  );
}

/**
 * B-26: the consultation as two columns of equal weight, the profile with the self-report in one and the note, medicines
 * and history in the other; one column under the other where the page is narrow. No half-empty rail, no stretched rows.
 */
export function RecordWorkspace({
  content,
  selfReportOpen = true,
  profileAfter,
  recordAfter,
}: {
  content: CaseContent;
  selfReportOpen?: boolean;
  profileAfter?: ReactNode;
  recordAfter?: ReactNode;
}) {
  const cls = useStyles();
  return (
    <div className={cls.workspace} data-record-workspace="">
      <div className={cls.workCol}>
        <ProfileRail content={content} selfReportOpen={selfReportOpen} />
        {profileAfter}
      </div>
      <div className={cls.workCol}>
        <RecordTabs content={content} withSelfReport={false} />
        {recordAfter}
      </div>
    </div>
  );
}

/**
 * 3.10 (B-27, 4): the note and record beside a referral, in one column: Notat, Legemidler and Historikk first (what is
 * copied from), then the profile with the self-report.
 */
export function RecordColumn({ content }: { content: CaseContent }) {
  const cls = useStyles();
  return (
    <div className={cls.workCol} data-record-column="">
      <RecordTabs content={content} withSelfReport={false} />
      <ProfileRail content={content} selfReportOpen={false} />
    </div>
  );
}

export function SelfReport({ content, defaultOpen = false }: { content: CaseContent; defaultOpen?: boolean }) {
  const cls = useStyles();
  const { s, t, lang } = useLang();
  const [open, setOpen] = useState(defaultOpen);
  const listId = useId();
  const sr = content.gp.selfReport;
  if (!sr.rows.length) return null;
  return (
    <section className={cls.self} aria-label={s('selfReport')}>
      <div className={cls.selfHead}>
        <span className={cls.selfTitle}>
          {s('selfReport')}
          <ProvenanceChip source="selfReport" />
          <span style={{ ...typographyStyles.caption1, color: tokens.colorNeutralForeground3 }}>{formatDate(sr.date, lang)}</span>
        </span>
        <Button
          appearance="outline"
          size="small"
          icon={open ? <ChevronDown16Regular /> : <ChevronRight16Regular />}
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen(!open)}
          data-try-target="self-report"
        >
          {open ? s('hideAnswers') : s('showAnswers')}
        </Button>
      </div>
      <span style={{ ...typographyStyles.caption1, color: tokens.colorNeutralForeground3 }}>{t(sr.intro)}</span>
      <dl className={cls.selfList} id={listId} hidden={!open}>
        {sr.rows.map((r, i) => (
          <div key={i} className={cls.selfRow}>
            <dt>{t(r.q)}</dt>
            <dd className={cls.selfA} style={{ margin: 0 }}>
              {t(r.a)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The record's three parts and which of them the participant has opened (3.10.2). */
export type RecordPart = 'note' | 'meds' | 'history';
const PARTS: RecordPart[] = ['note', 'meds', 'history'];
export const SEEN_EVENT = 'atlas-record-seen';

function seenKey(caseId: string) {
  // Under «atlas.study», so «Start på nytt» clears it with the rest of the study.
  return `atlas.study.seen.${caseId}`;
}
export function readSeen(caseId: string): RecordPart[] {
  try {
    const v = JSON.parse(window.sessionStorage.getItem(seenKey(caseId)) ?? '[]');
    return Array.isArray(v) ? (v.filter((x) => PARTS.includes(x)) as RecordPart[]) : [];
  } catch {
    return [];
  }
}
function markSeen(caseId: string, part: RecordPart) {
  const list = readSeen(caseId);
  if (list.includes(part)) return;
  try {
    window.sessionStorage.setItem(seenKey(caseId), JSON.stringify([...list, part]));
  } catch {
    /* storage may be blocked; the marks then last for this view only */
  }
  window.dispatchEvent(new CustomEvent(SEEN_EVENT, { detail: { caseId } }));
}

/** The record parts seen in a case, kept up to date as parts are opened. */
export function useRecordSeen(caseId: string): RecordPart[] {
  const [seen, setSeen] = useState<RecordPart[]>(() => readSeen(caseId));
  useEffect(() => {
    const on = () => setSeen(readSeen(caseId));
    on();
    window.addEventListener(SEEN_EVENT, on);
    return () => window.removeEventListener(SEEN_EVENT, on);
  }, [caseId]);
  return seen;
}

const useCards = makeStyles({
  wrap: { display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 },
  count: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground3, display: 'inline-flex', alignItems: 'center', gap: '6px', margin: 0 },
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    paddingInline: tokens.spacingHorizontalL,
    paddingBlock: tokens.spacingVerticalM,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusXLarge,
    minWidth: 0,
  },
  cardUnseen: { border: `1px solid ${tokens.colorBrandStroke2}` },
  head: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  tile: {
    width: '36px',
    height: '36px',
    flex: 'none',
    borderRadius: tokens.borderRadiusLarge,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokens.colorBrandBackground2,
    color: tokens.colorBrandForeground1,
    fontSize: '20px',
  },
  titleBox: { display: 'flex', flexDirection: 'column', minWidth: 0, flex: '1 1 160px' },
  title: { ...typographyStyles.subtitle2, margin: 0 },
  sub: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground3, display: 'inline-flex', gap: tokens.spacingHorizontalS, alignItems: 'center', flexWrap: 'wrap' },
  badge: {
    ...typographyStyles.caption1Strong,
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    borderRadius: tokens.borderRadiusCircular,
    paddingInline: tokens.spacingHorizontalS,
    paddingBlock: '2px',
    whiteSpace: 'nowrap',
  },
  badgeSeen: { backgroundColor: tokens.colorPaletteGreenBackground1, color: tokens.colorPaletteGreenForeground1 },
  badgeNew: { backgroundColor: tokens.colorBrandBackground2, color: tokens.colorBrandForeground2 },
  dot: { width: '8px', height: '8px', borderRadius: '50%', backgroundColor: tokens.colorBrandForeground1, flex: 'none' },
  preview: { ...typographyStyles.body1, color: tokens.colorNeutralForeground2, margin: 0 },
  toggle: { alignSelf: 'flex-start' },
  // 3.10.2: an unopened part's button pulses three times when the page opens, then rests; never with reduced motion.
  pulse: {
    animationName: {
      '0%': { boxShadow: `0 0 0 0 ${tokens.colorBrandStroke2}` },
      '60%': { boxShadow: `0 0 0 6px transparent` },
      '100%': { boxShadow: `0 0 0 0 transparent` },
    },
    animationDuration: '1.6s',
    animationIterationCount: '3',
    animationTimingFunction: 'ease-out',
    '@media (prefers-reduced-motion: reduce)': { animationName: 'none' },
  },
});

function SeenBadge({ seen }: { seen: boolean }) {
  const c = useCards();
  const { s } = useLang();
  return seen ? (
    <span className={mergeClasses(c.badge, c.badgeSeen)} data-record-seen="">
      <Checkmark12Regular aria-hidden="true" />
      {s('recordSeen')}
    </span>
  ) : (
    <span className={mergeClasses(c.badge, c.badgeNew)} data-record-unseen="">
      <span className={c.dot} aria-hidden="true" />
      {s('recordNotSeen')}
    </span>
  );
}

/**
 * 3.10.2 (pilot of 11 Dec, Jishnu 17 Dec): the note, the medicines and the history as three cards, one under the
 * other, in place of tabs that were missed. The note is open; the medicines and the history show a line and open on
 * «Vis alt». Each card says whether it has been opened, and the count above says how many of the three have.
 */
export function RecordTabs({ content, extraTop, selfReportOpen = true, withSelfReport = true }: { content: CaseContent; extraTop?: ReactNode; /** 3.9.4: the tour asks the participant to open it, so it starts closed there. */ selfReportOpen?: boolean; /** B-26: false where the self-report sits under the profile. */ withSelfReport?: boolean }) {
  const cls = useStyles();
  const c = useCards();
  const { s, t, lang } = useLang();
  const g = content.gp;
  const caseId = content.id;
  const seen = useRecordSeen(caseId);
  const [open, setOpen] = useState<Record<RecordPart, boolean>>({ note: true, meds: false, history: false });
  const medsId = useId();
  const histId = useId();
  const noMeds = g.meds.rows.length === 0;
  useEffect(() => {
    markSeen(caseId, 'note');
    // Nothing to open when the patient has no medicines: the card says so and counts as opened.
    if (noMeds) markSeen(caseId, 'meds');
  }, [caseId, noMeds]);
  const toggle = (part: RecordPart) => {
    setOpen((o) => ({ ...o, [part]: !o[part] }));
    markSeen(caseId, part);
  };
  const firstMed = g.meds.rows[0];
  const lastHist = g.history[0];
  return (
    <section className={c.wrap} aria-label={s('consultation')} data-record-cards="">
      <p className={c.count} data-record-count={seen.length}>
        <Eye16Regular aria-hidden="true" />
        {s('recordSeenCount', { n: String(seen.length), total: '3' })}
      </p>
      {extraTop}
      <div className={mergeClasses(c.card)} data-record-part="note">
        <div className={c.head}>
          <span className={c.tile} aria-hidden="true">
            <Note20Regular />
          </span>
          <div className={c.titleBox}>
            <h2 className={c.title}>{s('noteTitle')}</h2>
            <span className={c.sub}>
              <ProvenanceChip source="note" />
              {formatDate(g.note.date, lang)}
            </span>
          </div>
          <SeenBadge seen={seen.includes('note')} />
        </div>
        {withSelfReport && <SelfReport content={content} defaultOpen={selfReportOpen} />}
        <p className={cls.noteText}>{t(g.note.text)}</p>
      </div>
      <div className={mergeClasses(c.card, !seen.includes('meds') && c.cardUnseen)} data-record-part="meds">
        <div className={c.head}>
          <span className={c.tile} aria-hidden="true">
            <Pill20Regular />
          </span>
          <div className={c.titleBox}>
            <h2 className={c.title}>
              {s('tabMeds')} ({g.meds.rows.length})
            </h2>
            <span className={c.sub}>
              <ProvenanceChip source="record" />
            </span>
          </div>
          <SeenBadge seen={seen.includes('meds')} />
        </div>
        {!open.meds && <p className={c.preview}>{firstMed ? `${t(firstMed.name)}, ${t(firstMed.status)}` : t(g.meds.note)}</p>}
        {!noMeds && (
        <Button
          className={mergeClasses(c.toggle, !seen.includes('meds') && c.pulse)}
          appearance="outline"
          icon={open.meds ? <ChevronDown16Regular /> : <ChevronRight16Regular />}
          aria-expanded={open.meds}
          aria-controls={medsId}
          onClick={() => toggle('meds')}
          data-record-open="meds"
        >
          {open.meds ? s('recordHide') : s('recordShowAll', { n: String(g.meds.rows.length) })}
        </Button>
        )}
        <div id={medsId} hidden={!open.meds} className={cls.tabsWrap}>
          {g.meds.rows.length ? (
            <div className={cls.tableWrap} role="region" aria-label={s('tabMeds')} tabIndex={0}>
              <table className={cls.table}>
                <thead>
                  <tr>
                    <th className={cls.th}>{s('medsColName')}</th>
                    <th className={cls.th}>{s('medsColDose')}</th>
                    <th className={cls.th}>{s('medsColPeriod')}</th>
                    <th className={cls.th}>{s('medsColStatus')}</th>
                  </tr>
                </thead>
                <tbody>
                  {g.meds.rows.map((m, i) => (
                    <tr key={i}>
                      <td className={cls.td}>{t(m.name)}</td>
                      <td className={cls.td}>{t(m.dose)}</td>
                      <td className={cls.td}>{t(m.period)}</td>
                      <td className={cls.td}>{t(m.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={cls.prevText}>{s('none')}</p>
          )}
          <p className={cls.prevNote}>{t(g.meds.note)}</p>
        </div>
      </div>
      <div className={mergeClasses(c.card, !seen.includes('history') && c.cardUnseen)} data-record-part="history">
        <div className={c.head}>
          <span className={c.tile} aria-hidden="true">
            <History20Regular />
          </span>
          <div className={c.titleBox}>
            <h2 className={c.title}>
              {s('tabHistory')} ({g.history.length})
            </h2>
            <span className={c.sub}>
              <ProvenanceChip source="record" />
            </span>
          </div>
          <SeenBadge seen={seen.includes('history')} />
        </div>
        {!open.history && <p className={c.preview}>{lastHist ? `${formatDate(lastHist.date, lang)}: ${t(lastHist.text)}` : s('none')}</p>}
        <Button
          className={mergeClasses(c.toggle, !seen.includes('history') && c.pulse)}
          appearance="outline"
          icon={open.history ? <ChevronDown16Regular /> : <ChevronRight16Regular />}
          aria-expanded={open.history}
          aria-controls={histId}
          onClick={() => toggle('history')}
          data-record-open="history"
        >
          {open.history ? s('recordHide') : s('recordShowAll', { n: String(g.history.length) })}
        </Button>
        <ul id={histId} hidden={!open.history} className={cls.hist}>
          {g.history.map((h, i) => (
            <li key={i} className={cls.histItem}>
              <span className={cls.histDate}>{formatDate(h.date, lang)}</span>
              <span>{t(h.text)}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function PreviousReferralCard({ prev, source }: { prev: PreviousReferral; source: 'record' | 'dpsRecord' }) {
  const cls = useStyles();
  const { s, t, lang } = useLang();
  return (
    <section className={cls.prev} aria-label={s('previousReferral')}>
      <div className={cls.pLabelRow}>
        <h3 style={{ ...typographyStyles.subtitle2, margin: 0 }}>{s('previousReferral')}</h3>
        <ProvenanceChip source={source} />
      </div>
      <div className={cls.prevMeta}>
        <span>{s('previousSent', { date: formatDate(prev.sent, lang) })}</span>
        <span>{s('previousDecided', { date: formatDate(prev.decided, lang) })}</span>
        <StatusChip>{t(prev.outcome)}</StatusChip>
      </div>
      <p className={cls.prevText}>{t(prev.text)}</p>
      {prev.note && <p className={cls.prevNote}>{t(prev.note)}</p>}
    </section>
  );
}

export const recordStyles = useStyles;
export { mergeClasses };
