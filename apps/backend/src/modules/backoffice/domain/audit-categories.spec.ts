import { auditCategoryOf } from './audit-categories';

describe('auditCategoryOf', () => {
  it.each([
    ['opportunity.approve', 'DECISIONS'],
    ['verification.approve', 'DECISIONS'],
    ['user.suspend', 'DECISIONS'],
    ['points.adjust', 'POINTS'],
    ['event.award_points', 'POINTS'],
    ['redemption.fulfil', 'POINTS'],
    ['export.download', 'EXPORTS'],
    ['verification.view_document', 'EXPORTS'],
    ['user.contact.view', 'EXPORTS'],
    ['admin.sign_in', 'ACCESS'],
    ['admin.sign_in_denied', 'ACCESS'],
    ['team.invite', 'ACCESS'],
    ['settings.update', 'ACCESS'],
  ])('puts %s under %s', (action, category) => {
    expect(auditCategoryOf(action)).toBe(category);
  });

  it('leaves unlisted actions without a category', () => {
    expect(auditCategoryOf('note.create')).toBeNull();
    expect(auditCategoryOf('user.suspended')).toBeNull();
  });
});
