import {
  Button,
  Checkbox,
  Field,
  Input,
  MessageBar,
  MessageBarBody,
  Radio,
  RadioGroup,
  makeStyles,
  tokens,
  typographyStyles,
} from '@fluentui/react-components';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { InstrumentForm, InstrumentItem } from '../content/types';
import { instrument } from '../content';
import { FixedLang, useLang } from '../i18n/i18n';
import { readJSON, writeJSON } from '../state/persist';
import { GrowingTextarea, NextMark } from '../patterns/basics';
import type { LockedFields } from '../engine/forms';

/**
 * A stand-in for a Nettskjema form, used in review mode, in test builds and in
 * study mode with the preview flag. It renders the instrument's pages and
 * keeps answers only in this browser (they can be downloaded as CSV).
 */
export const PREVIEW_ANSWERS_KEY = 'atlas.preview.answers';

export interface PreviewAnswerRow {
  form: string;
  at: string;
  values: Record<string, string>;
}

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL, paddingBlock: tokens.spacingVerticalM },
  title: { ...typographyStyles.subtitle1, margin: 0, ':focus': { outline: 'none' } },
  previewNote: {
    ...typographyStyles.caption1,
    margin: 0,
    paddingInline: tokens.spacingHorizontalS,
    paddingBlock: tokens.spacingVerticalXS,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground2,
  },
  intro: { ...typographyStyles.body1, margin: 0, color: tokens.colorNeutralForeground2 },
  locked: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    padding: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
  },
  lockedHead: { ...typographyStyles.caption1Strong },
  lockedRow: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground2 },
  page: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground3 },
  stop: {
    ...typographyStyles.body1Strong,
    padding: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    border: `1px solid ${tokens.colorNeutralStroke1}`,
  },
  // Bottom-aligned: the «Trykk her» mark above «Neste» must not stretch «Tilbake» (3.8).
  nav: { display: 'flex', gap: tokens.spacingHorizontalS, justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap' },
  privacy: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground3, margin: 0 },
  scale: { display: 'flex', flexWrap: 'wrap', gap: '2px' },
  anchors: { display: 'flex', justifyContent: 'space-between', ...typographyStyles.caption1, color: tokens.colorNeutralForeground3 },
  // With «Vet ikke» (3.6, I-18): the anchors sit under the points, inside the group, and «Vet ikke» starts a line of its own.
  anchorsInGroup: { flexBasis: '100%', display: 'flex', justifyContent: 'space-between', ...typographyStyles.caption1, color: tokens.colorNeutralForeground3 },
  dontKnow: { flexBasis: '100%', marginTop: tokens.spacingVerticalXS },
  // Each question stands out from its answers (3.8, Jishnu, 24 November): the question in semibold body text, the
  // «(valgfritt)» mark in regular grey after it, and a hairline between questions so one ends before the next begins.
  question: { ...typographyStyles.body1Strong, color: tokens.colorNeutralForeground1, paddingBottom: tokens.spacingVerticalXS },
  optional: { ...typographyStyles.body1, color: tokens.colorNeutralForeground3 },
  partHead: { ...typographyStyles.subtitle2, margin: 0, paddingTop: tokens.spacingVerticalM },
  note: { ...typographyStyles.body1, margin: 0, padding: tokens.spacingHorizontalM, borderRadius: tokens.borderRadiusMedium, backgroundColor: tokens.colorNeutralBackground3 },
  item: { paddingTop: tokens.spacingVerticalL, borderTopWidth: '1px', borderTopStyle: 'solid', borderTopColor: tokens.colorNeutralStroke2 },
});

function scaleRange(item: InstrumentItem): number[] {
  switch (item.type) {
    case 'agree7':
    case 'confidence7':
    case 'helpful7':
    case 'likely7':
    case 'scale7':
      return [1, 2, 3, 4, 5, 6, 7];
    case 'nps11':
      return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    case 'clarity5':
      return [1, 2, 3, 4, 5];
    default:
      return [];
  }
}

export function findForm(formKey: string): InstrumentForm | undefined {
  return instrument.forms.find((f) => f.key === formKey);
}

function PreviewFormInner({
  formKey,
  locked,
  onPageChange,
  onSent,
  markForward,
  resumed,
}: {
  formKey: string;
  locked: LockedFields;
  onPageChange: (page?: number) => void;
  onSent: () => void;
  /** The form's forward press is the study's next step: it carries the «Trykk her» mark (3.8). */
  markForward?: boolean;
  /** The case is done and the rest of the form is open: the stop page says so instead of «Stopp her» (3.8). */
  resumed?: boolean;
}) {
  const cls = useStyles();
  const { t, s } = useLang();
  const form = useMemo(() => findForm(formKey), [formKey]);
  const [page, setPage] = useState(0);
  const [values, setValues] = useState<Record<string, string>>({});
  const [missing, setMissing] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const headRef = useRef<HTMLHeadingElement>(null);
  const uid = useId();
  const turned = useRef(false);

  // A page change moves focus to the page's heading, as a new page would (WCAG 2.4.3).
  useEffect(() => {
    if (!turned.current) return;
    headRef.current?.focus();
  }, [page]);

  if (!form) return <MessageBar intent="error"><MessageBarBody>{s('formNotReady')}</MessageBarBody></MessageBar>;
  const total = form.pages.length;
  // 3.9 (B-4): an item with showIf is on the page only once its choice has that answer, as Nettskjema's routing shows it.
  const shown = (it: InstrumentItem) => {
    if (!it.showIf) return true;
    const src = form.pages.flatMap((p) => p.items).find((x) => x.codebook === it.showIf?.item);
    const option = src?.options?.find((o) => o.code === it.showIf?.option);
    return !!option && values[it.showIf.item] === option.nb;
  };
  const items = (form.pages[page]?.items ?? []).filter(shown);
  const idFor = (codebook: string) => `${uid}-${codebook}`;

  // The «Trykk her» mark comes only once the page's required questions are answered: the next step, not a shortcut
  // past them (Jishnu, 24 November).
  const pageComplete = items.every((it) => it.type === 'locked' || it.type === 'stop' || !it.required || !!(values[it.codebook] ?? '').trim());

  const validate = () => {
    for (const it of items) {
      if (it.type === 'locked' || it.type === 'stop') continue;
      if (it.required && !(values[it.codebook] ?? '').trim()) {
        setMissing(it.codebook);
        // Focus the first control of the first unanswered question.
        window.requestAnimationFrame(() => {
          const root = document.getElementById(idFor(it.codebook));
          root?.querySelector<HTMLElement>('input, textarea')?.focus();
        });
        return false;
      }
    }
    setMissing(null);
    return true;
  };

  const turn = (to: number) => {
    turned.current = true;
    setPage(to);
    onPageChange(to);
  };

  const send = () => {
    if (!validate()) return;
    const rows = readJSON<PreviewAnswerRow[]>(PREVIEW_ANSWERS_KEY) ?? [];
    // An answer left in an item that was hidden again is not sent, as Nettskjema sends none for a hidden question.
    const hidden = new Set(form.pages.flatMap((p) => p.items).filter((it) => !shown(it)).map((it) => it.codebook));
    const sentValues = Object.fromEntries(Object.entries(values).filter(([k]) => !hidden.has(k)));
    rows.push({ form: formKey, at: new Date().toISOString(), values: { ...locked, ...sentValues } });
    writeJSON(PREVIEW_ANSWERS_KEY, rows);
    setSent(true);
    onPageChange();
    onSent();
  };

  if (sent) {
    return (
      <div className={cls.root}>
        <p className={cls.intro}>{t(form.receipt)}</p>
      </div>
    );
  }

  // 3.8: the locked fields (role, interview answer, study name, step, version) go with the answers but are not shown:
  // the participant does not need them (Jishnu, 24 November).
  return (
    <form
      className={cls.root}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (page < total - 1) {
          if (validate()) turn(page + 1);
        } else send();
      }}
    >
      <p className={cls.previewNote}>{s('previewFormNote')}</p>
      <h2 className={cls.title} ref={headRef} tabIndex={-1}>
        {t(form.title)}
        <span className={cls.page}> · {s('previewPageOf', { n: page + 1, total })}</span>
      </h2>
      {page === 0 && <p className={cls.intro}>{t(form.intro)}</p>}
      {page === 0 && <p className={cls.privacy}>{t(instrument.privacyLine)}</p>}
      {items
        .filter((it) => it.type !== 'locked')
        .map((it) => {
          // 3.8, part C: a part's heading (the closing form) and a plain line (where a case form turns to ATLAS).
          if (it.type === 'heading') {
            return (
              <h3 key={it.id} className={cls.partHead}>
                {t(it.text)}
              </h3>
            );
          }
          if (it.type === 'note') {
            return (
              <p key={it.id} className={cls.note}>
                {t(it.text)}
              </p>
            );
          }
          if (it.type === 'stop') {
            return (
              <p key={it.id} className={cls.stop}>
                {resumed ? s('previewStopDone') : t(it.text)}
              </p>
            );
          }
          const range = scaleRange(it);
          const label = {
            className: cls.question,
            children: it.required ? (
              t(it.text)
            ) : (
              <>
                {t(it.text)} <span className={cls.optional}>{s('optionalMark')}</span>
              </>
            ),
          };
          const invalid = missing === it.codebook;
          const fieldState = invalid ? { validationState: 'error' as const, validationMessage: s('requiredMissing') } : {};
          if (range.length) {
            const anchorsId = `${idFor(it.codebook)}-anchors`;
            return (
              <div key={it.id} id={idFor(it.codebook)} className={cls.item}>
                <Field label={label} hint={it.hint ? t(it.hint) : undefined} required={it.required} {...fieldState}>
                  <RadioGroup
                    layout="horizontal"
                    value={values[it.codebook] ?? ''}
                    onChange={(_, d) => {
                      setValues({ ...values, [it.codebook]: d.value });
                      if (invalid) setMissing(null);
                    }}
                    className={cls.scale}
                    aria-describedby={it.anchors ? anchorsId : undefined}
                  >
                    {range.map((n) => (
                      <Radio key={n} value={String(n)} label={String(n)} />
                    ))}
                    {/* «Vet ikke» after the scale (3.6, I-18): the anchors under the points first, so «Vet ikke» is not read as a point. */}
                    {it.dontKnow && it.anchors && (
                      <div className={cls.anchorsInGroup} id={anchorsId}>
                        <span>{`${range[0]}: ${t(it.anchors.low)}`}</span>
                        <span>{`${range[range.length - 1]}: ${t(it.anchors.high)}`}</span>
                      </div>
                    )}
                    {it.dontKnow && <Radio className={cls.dontKnow} value={it.dontKnow.nb} label={t(it.dontKnow)} />}
                  </RadioGroup>
                </Field>
                {it.anchors && !it.dontKnow && (
                  <div className={cls.anchors} id={anchorsId}>
                    <span>{`${range[0]}: ${t(it.anchors.low)}`}</span>
                    {/* 3.9.6 (B-22, C14): the middle point's label, where the item sets one. */}
                    {it.anchors.mid && <span>{`${range[Math.floor(range.length / 2)]}: ${t(it.anchors.mid)}`}</span>}
                    <span>{`${range[range.length - 1]}: ${t(it.anchors.high)}`}</span>
                  </div>
                )}
              </div>
            );
          }
          if ((it.type === 'choice' || it.type === 'importance3') && it.options) {
            return (
              <div key={it.id} id={idFor(it.codebook)} className={cls.item}>
                <Field label={label} hint={it.hint ? t(it.hint) : undefined} required={it.required} {...fieldState}>
                  <RadioGroup
                    value={values[it.codebook] ?? ''}
                    onChange={(_, d) => {
                      setValues({ ...values, [it.codebook]: d.value });
                      if (invalid) setMissing(null);
                    }}
                  >
                    {it.options.map((o) => (
                      <Radio key={o.nb} value={o.nb} label={t(o)} />
                    ))}
                  </RadioGroup>
                </Field>
              </div>
            );
          }
          if (it.type === 'consent' && it.options?.length) {
            // One required tick box; ticked sends its option's Norwegian text, as Nettskjema sends the option.
            const yes = it.options[0];
            return (
              <div key={it.id} id={idFor(it.codebook)} className={cls.item}>
                <Field label={label} hint={it.hint ? t(it.hint) : undefined} required={it.required} {...fieldState}>
                  <Checkbox
                    label={t(yes)}
                    checked={values[it.codebook] === yes.nb}
                    onChange={(_, d) => {
                      setValues({ ...values, [it.codebook]: d.checked === true ? yes.nb : '' });
                      if (invalid && d.checked === true) setMissing(null);
                    }}
                  />
                </Field>
              </div>
            );
          }
          if (it.type === 'text') {
            return (
              <div key={it.id} id={idFor(it.codebook)} className={cls.item}>
                <Field label={label} hint={it.hint ? t(it.hint) : undefined} required={it.required} {...fieldState}>
                  <Input value={values[it.codebook] ?? ''} onChange={(_, d) => setValues({ ...values, [it.codebook]: d.value })} />
                </Field>
              </div>
            );
          }
          return (
            <div key={it.id} id={idFor(it.codebook)} className={cls.item}>
              {it.privacyLine && <p className={cls.privacy}>{t(instrument.privacyLine)}</p>}
              <Field label={label} hint={it.hint ? t(it.hint) : undefined} required={it.required} {...fieldState}>
                <GrowingTextarea
                  value={values[it.codebook] ?? ''}
                  maxLength={3800}
                  onChange={(_, d) => {
                    setValues({ ...values, [it.codebook]: d.value });
                    if (invalid && d.value.trim()) setMissing(null);
                  }}
                />
              </Field>
            </div>
          );
        })}
      <div className={cls.nav}>
        <Button type="button" disabledFocusable={page === 0} onClick={() => page > 0 && turn(page - 1)}>
          {s('back')}
        </Button>
        <NextMark on={!!markForward && pageComplete}>
          <Button type="submit" appearance="primary">
            {page < total - 1 ? s('next') : s('previewSend')}
          </Button>
        </NextMark>
      </div>
    </form>
  );
}

/** All preview answers as CSV (semicolon separated, quoted). */
export function previewCsv(): string {
  const rows = readJSON<PreviewAnswerRow[]>(PREVIEW_ANSWERS_KEY) ?? [];
  const keys = new Set<string>(['form', 'at']);
  rows.forEach((r) => Object.keys(r.values).forEach((k) => keys.add(k)));
  const header = [...keys];
  const q = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = [header.map(q).join(';')];
  rows.forEach((r) => {
    lines.push(header.map((k) => q(k === 'form' ? r.form : k === 'at' ? r.at : r.values[k] ?? '')).join(';'));
  });
  return lines.join('\n');
}

/** Download the preview answers (study preview and review mode without form addresses). */
export function downloadPreviewCsv(name = 'atlas-forhandsvisning.csv') {
  const blob = new Blob([`\uFEFF${previewCsv()}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * The preview of a form, in Norwegian like the form in Nettskjema (3.8, part C, F17). In English, one line above it
 * says so; the panel and the app around it keep the reader's language.
 */
export function PreviewForm(props: Parameters<typeof PreviewFormInner>[0]) {
  const { lang, s } = useLang();
  return (
    <>
      {lang === 'en' && <p style={{ margin: 0 }} data-forms-norwegian="">{s('formsInNorwegian')}</p>}
      <FixedLang lang="nb">
        <div lang="nb">
          <PreviewFormInner {...props} />
        </div>
      </FixedLang>
    </>
  );
}
