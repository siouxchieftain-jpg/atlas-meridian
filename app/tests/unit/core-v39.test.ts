import { describe, expect, it } from 'vitest';
import { allCasesDone, casesDone, coreCases, currentCase, partOf } from '../../src/study/parts';
import { forRole } from '../../src/state/study';
import { CASE_FORM, STEP_ORDER, type StudyState } from '../../src/state/types';
import { STEP_CASE } from '../../src/engine/forms';

/** The smallest state the helpers read. */
const state = (roleChoice: StudyState['roleChoice'], done: string[]): StudyState =>
  ({ roleChoice, phase: Object.fromEntries(done.map((c) => [c, 'done'])) }) as unknown as StudyState;

describe('Torbjørn is the GP\'s fourth core case (3.9, ruling B-1)', () => {
  it('gives both roles four cases, in the study\'s order (3.9.5, ruling B-21: Torbjørn is a DPS case too)', () => {
    expect(coreCases('gp')).toEqual(['kari', 'erlend', 'astrid', 'torbjorn']);
    expect(coreCases('dps')).toEqual(['kari', 'erlend', 'astrid', 'torbjorn']);
  });

  it('puts the step after Astrid and before the closing form, in part 2', () => {
    expect(STEP_ORDER.indexOf('torbjorn')).toBe(STEP_ORDER.indexOf('astrid') + 1);
    expect(STEP_ORDER.indexOf('helhet')).toBe(STEP_ORDER.indexOf('torbjorn') + 1);
    expect(partOf('torbjorn')).toBe(2);
    expect(partOf('helhet')).toBe(3);
  });

  it('ties the case to its form, S7, both ways', () => {
    expect(CASE_FORM.torbjorn).toBe('S7');
    expect(STEP_CASE.S7).toBe('torbjorn');
  });

  it('stops both roles at Torbjørn (3.9.5, ruling B-21)', () => {
    expect(forRole('torbjorn', 'dps-kliniker')).toBe('torbjorn');
    expect(forRole('torbjorn', 'fastlege')).toBe('torbjorn');
    expect(forRole('astrid', 'dps-kliniker')).toBe('astrid');
  });

  it('counts the cases done against the role\'s own list', () => {
    const gp = state('fastlege', ['kari', 'erlend', 'astrid']);
    expect(casesDone(gp)).toBe(3);
    expect(allCasesDone(gp)).toBe(false);
    expect(currentCase(gp)).toBe('torbjorn');
    const dps = state('dps-kliniker', ['kari', 'erlend', 'astrid']);
    expect(allCasesDone(dps)).toBe(false);
    expect(currentCase(dps)).toBe('torbjorn');
    const dpsAll = state('dps-kliniker', ['kari', 'erlend', 'astrid', 'torbjorn']);
    expect(allCasesDone(dpsAll)).toBe(true);
    expect(currentCase(dpsAll)).toBeUndefined();
  });

  it('keeps three cases for a DPS participant who went past Torbjørn under 3.9.4 (check 24)', () => {
    const legacy = { ...state('dps-kliniker', ['kari', 'erlend', 'astrid']), furthest: 'helhet' } as StudyState;
    expect(allCasesDone(legacy)).toBe(true);
    expect(currentCase(legacy)).toBeUndefined();
    // 3.9.5, just past Astrid: the step is Torbjørn's and his case is not opened yet. He counts (check 25).
    const justPast = { ...state('dps-kliniker', ['kari', 'erlend', 'astrid']), furthest: 'torbjorn' } as StudyState;
    expect(currentCase(justPast)).toBe('torbjorn');
    expect(allCasesDone(justPast)).toBe(false);
    // Still at Astrid, or a GP: Torbjørn counts.
    const atAstrid = { ...state('dps-kliniker', ['kari', 'erlend']), furthest: 'astrid' } as StudyState;
    expect(currentCase(atAstrid)).toBe('astrid');
    const gp = { ...state('fastlege', ['kari', 'erlend', 'astrid']), furthest: 'helhet' } as StudyState;
    expect(currentCase(gp)).toBe('torbjorn');
  });
});
