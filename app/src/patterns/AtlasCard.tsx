import { makeStyles, mergeClasses, tokens, typographyStyles } from '@fluentui/react-components';
import { Eye20Regular, LockClosed16Regular, LockClosed20Regular } from '@fluentui/react-icons';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { vocab } from '../content';
import { useLang } from '../i18n/i18n';
import { band, guideImage } from '../theme/constants';

/**
 * ATLAS as one card on a case page (3.8, Jishnu 24 November): the same card in both states, so the participant sees where
 * ATLAS will be before it opens. Before «Vis ATLAS» it stands locked and faded and names only what is hidden; after, it
 * holds the boxes and their parts. The first time it opens on a case it arrives: it comes into view, fades in, and its
 * heading takes focus.
 */

/** Cases whose locked card was on screen: the next open card for that case arrives (once). */
const lockedSeen = new Set<string>();
export function markLockedSeen(caseId: string) {
  lockedSeen.add(caseId);
}
export function hasArrival(caseId: string): boolean {
  return lockedSeen.has(caseId);
}
export function clearArrival(caseId: string) {
  lockedSeen.delete(caseId);
}

const lavender = band.systemMarker.colour;

const useStyles = makeStyles({
  card: {
    position: 'relative',
    // The fade's cloth paints under the card's words (3.9.5, check 24).
    isolation: 'isolate',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    // B-26: open, the card is a place of its own that holds the eye: ATLAS's colour round it, a wide band on top, a
    // tinted ground and a deeper shadow (was a thin grey line with a 4 px band on white).
    padding: '16px 20px 20px',
    borderRadius: tokens.borderRadiusXLarge,
    border: `2px solid ${lavender}`,
    borderTop: `8px solid ${lavender}`,
    backgroundColor: '#F7F6FE',
    boxShadow: tokens.shadow16,
    scrollMarginTop: 'calc(var(--atlas-header-h, 48px) + 12px)',
    '@media (forced-colors: active)': { borderTop: '4px solid Highlight' },
  },
  locked: {
    borderTopStyle: 'dashed',
    borderRightStyle: 'dashed',
    borderBottomStyle: 'dashed',
    borderLeftStyle: 'dashed',
    borderTopColor: tokens.colorNeutralStroke1,
    backgroundColor: tokens.colorNeutralBackground2,
    boxShadow: 'none',
  },
  arrive: {
    animationName: {
      from: { opacity: 0, transform: 'translateY(10px)', boxShadow: `0 0 0 0 ${lavender}66` },
      '35%': { opacity: 1, transform: 'translateY(0)', boxShadow: `0 0 0 6px ${lavender}40` },
      to: { opacity: 1, transform: 'translateY(0)', boxShadow: tokens.shadow16 },
    },
    animationDuration: '1.6s',
    animationTimingFunction: 'ease-out',
    '@media (prefers-reduced-motion: reduce)': { animationName: 'none' },
  },
  head: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' },
  title: {
    ...typographyStyles.title3,
    margin: 0,
    letterSpacing: '0.06em',
    color: '#3A2E99',
    ':focus': { outline: 'none' },
    ':focus-visible': { outline: `2px solid ${tokens.colorStrokeFocus2}`, outlineOffset: '2px' },
  },
  titleLocked: { color: tokens.colorNeutralForeground3 },
  caption: { ...typographyStyles.caption1Strong, color: tokens.colorBrandForeground1 },
  // 3.10.4 (live test 17 Dec, L6): «Med ATLAS» as a filled badge that is seen at once, not a faint caption.
  pill: {
    marginInlineStart: 'auto',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '6px 14px',
    borderRadius: tokens.borderRadiusCircular,
    ...typographyStyles.body1Strong,
    backgroundColor: tokens.colorBrandBackground,
    color: tokens.colorNeutralForegroundOnBrand,
    boxShadow: `0 0 0 3px ${tokens.colorBrandBackground2}`,
  },
  pillLocked: { backgroundColor: tokens.colorNeutralBackground4, color: tokens.colorNeutralForeground2 },
  arrived: { ...typographyStyles.body1Strong, margin: 0, color: tokens.colorBrandForeground1 },
  // 3.9.5 (ruling B-21, mock L): locked, the card is ATLAS's place on the page: the organza in black and white behind
  // white, a lock in a white circle, what opens here, and «Uten ATLAS». Nothing moves while it is locked.
  lockedCard: {
    position: 'relative',
    isolation: 'isolate',
    overflow: 'hidden',
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: tokens.spacingHorizontalL,
    rowGap: tokens.spacingVerticalM,
    minHeight: '96px',
    paddingInline: tokens.spacingHorizontalXXL,
    paddingBlock: tokens.spacingVerticalXL,
    borderRadius: tokens.borderRadiusMedium,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    backgroundColor: tokens.colorNeutralBackground1,
    scrollMarginTop: 'calc(var(--atlas-header-h, 48px) + 12px)',
    '@media (forced-colors: active)': { border: '1px solid CanvasText' },
  },
  art: {
    position: 'absolute',
    inset: 0,
    zIndex: -2,
    backgroundImage: guideImage,
    backgroundSize: 'cover',
    backgroundPosition: 'center 60%',
    filter: 'grayscale(1) contrast(1.05)',
    opacity: 0.45,
    pointerEvents: 'none',
    '@media (forced-colors: active)': { display: 'none' },
    '@media print': { display: 'none' },
  },
  // White from the left, so the words sit on white and the cloth shows on the right.
  artWash: {
    position: 'absolute',
    inset: 0,
    zIndex: -1,
    background: 'linear-gradient(90deg, #FFFFFF 18%, rgba(255, 255, 255, 0.55) 55%, rgba(255, 255, 255, 0.15) 100%)',
    pointerEvents: 'none',
    '@media (forced-colors: active)': { display: 'none' },
  },
  lockCircle: {
    flex: '0 0 44px',
    width: '44px',
    height: '44px',
    boxSizing: 'border-box',
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke1}`,
    boxShadow: tokens.shadow2,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: tokens.colorNeutralForeground2,
  },
  lockedBody: { flex: '1 1 320px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  lockedName: {
    ...typographyStyles.caption1Strong,
    margin: 0,
    color: tokens.colorNeutralForeground3,
    letterSpacing: '0.04em',
    ':focus': { outline: 'none' },
    ':focus-visible': { outline: `2px solid ${tokens.colorStrokeFocus2}`, outlineOffset: '2px' },
  },
  badge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    minHeight: '24px',
    paddingInline: '10px',
    borderRadius: tokens.borderRadiusMedium,
    border: `1px solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
    ...typographyStyles.caption1Strong,
    color: tokens.colorNeutralForeground1,
  },
  // When ATLAS opens, the black-and-white cloth fades out (200 ms) as the card arrives; no motion where motion is reduced.
  fadeArt: {
    position: 'absolute',
    inset: 0,
    backgroundImage: guideImage,
    backgroundSize: 'cover',
    backgroundPosition: 'center 60%',
    filter: 'grayscale(1)',
    pointerEvents: 'none',
    zIndex: -1,
    borderRadius: 'inherit',
    opacity: 0,
    animationName: { from: { opacity: 0.45 }, to: { opacity: 0 } },
    animationDuration: '200ms',
    animationTimingFunction: 'ease-out',
    '@media (prefers-reduced-motion: reduce)': { display: 'none' },
    '@media (forced-colors: active)': { display: 'none' },
  },
});

export function AtlasCard({
  on,
  arrive,
  children,
  locked,
  arriveLine,
}: {
  /** ATLAS is open on this case. */
  on: boolean;
  /** The first time it opens on this case: come into view, fade in, take focus. */
  arrive?: boolean;
  children?: ReactNode;
  /** Data attribute for the locked card (tests, review notes). */
  locked?: boolean;
  /** «ATLAS er nå på for denne saken.», until the participant starts on the parts (review R14). */
  arriveLine?: boolean;
}) {
  const cls = useStyles();
  const { s, t } = useLang();
  const headId = useId();
  const rootRef = useRef<HTMLElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!arrive) return;
    // After the route's own focus move (the page heading), so the card's heading is where the participant lands.
    const id = window.setTimeout(() => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      // The task strip above the card comes into view with it, so the task is read first (review N2).
      // On a short screen, where strip and heading do not fit together, the card itself comes into view, so the focused
      // heading is seen (WCAG 2.4.11).
      const strip = rootRef.current?.previousElementSibling as HTMLElement | null;
      const fits = !!strip && strip.hasAttribute('data-task-parts') && strip.offsetHeight + 160 < window.innerHeight;
      (fits ? strip : rootRef.current)?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
      headRef.current?.focus({ preventScroll: true });
    }, 80);
    return () => window.clearTimeout(id);
  }, [arrive]);
  if (!on)
    return (
      <section ref={rootRef} className={cls.lockedCard} aria-labelledby={headId} data-atlas-card="locked" data-case-only={locked ? '' : undefined}>
        <div className={cls.art} aria-hidden="true" />
        <div className={cls.artWash} aria-hidden="true" />
        <span className={cls.lockCircle} aria-hidden="true">
          <LockClosed20Regular />
        </span>
        <div className={cls.lockedBody}>
          <h2 className={cls.lockedName} id={headId} ref={headRef} tabIndex={-1}>
            ATLAS
          </h2>
          {children}
        </div>
        <span className={cls.badge}>
          <LockClosed16Regular aria-hidden="true" />
          {s('utenAtlas')}
        </span>
      </section>
    );
  return (
    <section
      ref={rootRef}
      className={mergeClasses(cls.card, !on && cls.locked, arrive && cls.arrive)}
      aria-labelledby={headId}
      data-atlas-card={on ? 'on' : 'locked'}
      data-case-only={locked ? '' : undefined}
    >
      {arrive && <div className={cls.fadeArt} aria-hidden="true" />}
      <div className={cls.head}>
        <h2 className={mergeClasses(cls.title, !on && cls.titleLocked)} id={headId} ref={headRef} tabIndex={-1}>
          ATLAS
        </h2>
        {/* Locked, the card names nothing of what ATLAS shows (review R1). */}
        {on && <span className={cls.caption}>{t(vocab.band.caption)}</span>}
        <span className={mergeClasses(cls.pill, !on && cls.pillLocked)}>
          {on ? <Eye20Regular aria-hidden="true" /> : <LockClosed16Regular aria-hidden="true" />}
          {on ? s('medAtlas') : s('utenAtlas')}
        </span>
      </div>
      {arriveLine && <p className={cls.arrived}>{s('atlasOnNow')}</p>}
      {children}
    </section>
  );
}
