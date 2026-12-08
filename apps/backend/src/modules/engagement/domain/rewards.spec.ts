import { nextBenefitAt, redemptionCode, redemptionRefusal } from './rewards';

describe('rewards rules', () => {
  const reward = { available: true, stock: null, cost: 500, requiredLevel: null };
  const member = (balance: number, level = 1) => ({ balance, level });

  it('refuses an unavailable reward first, then the level, stock and points', () => {
    expect(redemptionRefusal({ ...reward, available: false, stock: 0, requiredLevel: 4 }, member(0))).toBe(
      'REWARD_UNAVAILABLE',
    );
    expect(redemptionRefusal({ ...reward, stock: 0, requiredLevel: 3 }, member(0, 2))).toBe('LEVEL_TOO_LOW');
    expect(redemptionRefusal({ ...reward, stock: 0 }, member(0))).toBe('OUT_OF_STOCK');
    expect(redemptionRefusal(reward, member(499))).toBe('INSUFFICIENT_POINTS');
    expect(redemptionRefusal(reward, member(500))).toBeNull();
    expect(redemptionRefusal({ ...reward, stock: 1, requiredLevel: 3 }, member(900, 3))).toBeNull();
  });

  it('points to the cheapest reward still out of reach, else the next level', () => {
    expect(nextBenefitAt([300, 500, 1500], 320, 500)).toBe(500);
    expect(nextBenefitAt([300, 500], 900, 1500)).toBe(1500);
    expect(nextBenefitAt([], 0, 100)).toBe(100);
  });

  it('makes readable codes without look-alike characters', () => {
    const code = redemptionCode();
    expect(code).toMatch(/^BOH-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(code.slice(4)).not.toMatch(/[01IOL]/);
    expect(redemptionCode(() => 0)).toBe('BOH-AAAA-AAAA');
  });
});
