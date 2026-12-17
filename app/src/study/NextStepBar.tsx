import { Button, makeStyles, tokens, typographyStyles } from '@fluentui/react-components';
import { ArrowDown16Regular, ArrowUp16Regular } from '@fluentui/react-icons';
import { useEffect, useRef, useState } from 'react';
import { useLang } from '../i18n/i18n';
import { guide } from '../theme/constants';

const useStyles = makeStyles({
  bar: {
    position: 'fixed',
    left: '50%',
    bottom: '16px',
    transform: 'translateX(-50%)',
    zIndex: 860,
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
    maxWidth: 'min(680px, calc(100vw - 32px))',
    paddingInline: tokens.spacingHorizontalL,
    paddingBlock: tokens.spacingVerticalS,
    borderRadius: tokens.borderRadiusXLarge,
    backgroundColor: '#26215C',
    color: '#FFFFFF',
    boxShadow: tokens.shadow16,
    animationName: { from: { opacity: 0, transform: 'translate(-50%, 12px)' }, to: { opacity: 1, transform: 'translate(-50%, 0)' } },
    animationDuration: '220ms',
    animationTimingFunction: 'ease-out',
    '@media (prefers-reduced-motion: reduce)': { animationName: 'none' },
    '@media print': { display: 'none' },
  },
  tag: {
    ...typographyStyles.caption1Strong,
    flex: 'none',
    paddingInline: '8px',
    paddingBlock: '2px',
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: guide.coral,
    color: '#3D1408',
  },
  text: { ...typographyStyles.body1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  go: { flex: 'none' },
});

/** The page's one marked control («Trykk her»): its wrapper and the control inside it. */
function findMark(): { wrap: HTMLElement; control: HTMLElement } | null {
  for (const wrap of Array.from(document.querySelectorAll<HTMLElement>('[data-next-mark]'))) {
    if (wrap.offsetParent === null) continue;
    const control = wrap.querySelector<HTMLElement>('button, a, [role="button"]');
    if (control) return { wrap, control };
  }
  return null;
}

/**
 * 3.10.6 (live test 17 Dec): when the page's one marked step («Trykk her») is out of view, a bar at the foot of the
 * window names it and takes the participant there. It follows the mark, so it never says anything the page does not.
 */
export function NextStepBar() {
  const cls = useStyles();
  const { s } = useLang();
  const [target, setTarget] = useState<{ wrap: HTMLElement; label: string; above: boolean } | null>(null);
  const markRef = useRef<{ wrap: HTMLElement; control: HTMLElement } | null>(null);
  useEffect(() => {
    let io: IntersectionObserver | null = null;
    let raf = 0;
    const watch = () => {
      raf = 0;
      const found = findMark();
      if (found?.wrap === markRef.current?.wrap && found?.control.textContent === markRef.current?.control.textContent) return;
      markRef.current = found;
      io?.disconnect();
      if (!found) {
        setTarget(null);
        return;
      }
      io = new IntersectionObserver(
        ([entry]) => {
          const label = (found.control.textContent ?? '').trim();
          if (entry.isIntersecting || !label) setTarget(null);
          else setTarget({ wrap: found.wrap, label, above: entry.boundingClientRect.top < 0 });
        },
        { threshold: 0.6 },
      );
      io.observe(found.wrap);
    };
    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(watch);
    };
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-next-mark', 'hidden'] });
    schedule();
    return () => {
      mo.disconnect();
      io?.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);
  if (!target) return null;
  const goThere = () => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.wrap.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    markRef.current?.control.focus({ preventScroll: true });
  };
  return (
    <div className={cls.bar} role="region" aria-label={s('nextStepBarLabel')} data-next-step-bar="">
      <span className={cls.tag} aria-hidden="true">
        {s('nextStepBarTag')}
      </span>
      <span className={cls.text}>{s('nextStepBarText', { what: target.label })}</span>
      <Button className={cls.go} size="small" appearance="primary" icon={target.above ? <ArrowUp16Regular /> : <ArrowDown16Regular />} onClick={goThere}>
        {s('nextStepBarGo')}
      </Button>
    </div>
  );
}
