import type { PrismaClient } from '../../../src/generated/prisma/client';

/**
 * Starter saved replies for the support inbox (contracts/admin GET /support/macros). There is
 * no editor for them yet, so they are seeded in every environment. Fixed ids, create-only:
 * a reply changed in the database is never overwritten by a later seed.
 */
export const SUPPORT_MACROS = [
  {
    id: '0193f6a0-0000-7000-8000-000000000001',
    title: 'Points under review',
    en: 'Thanks for reaching out. We are checking the event check-in records now and will add any missing points within one working day.',
    ar: 'شكرًا لتواصلك. نراجع الآن سجلات الحضور في الفعالية، وسنضيف أي نقاط ناقصة خلال يوم عمل واحد.',
  },
  {
    id: '0193f6a0-0000-7000-8000-000000000002',
    title: 'Points added',
    en: 'We have added the missing points to your account. You can see them in your points history now.',
    ar: 'أضفنا النقاط الناقصة إلى حسابك، ويمكنك رؤيتها الآن في سجل نقاطك.',
  },
  {
    id: '0193f6a0-0000-7000-8000-000000000003',
    title: 'Verification documents needed',
    en: 'To finish verification we need a clear copy of your documents. Please upload them from Profile → Verification.',
    ar: 'لإكمال التوثيق نحتاج نسخة واضحة من مستنداتك. يرجى رفعها من الملف الشخصي ← التوثيق.',
  },
  {
    id: '0193f6a0-0000-7000-8000-000000000004',
    title: 'Password reset sent',
    en: 'We have sent a password reset link to the email on your account. It works for 30 minutes.',
    ar: 'أرسلنا رابط إعادة تعيين كلمة المرور إلى البريد المسجل في حسابك، ويعمل لمدة 30 دقيقة.',
  },
  {
    id: '0193f6a0-0000-7000-8000-000000000005',
    title: 'Anything else?',
    en: 'Glad we could help. Is there anything else we can do for you?',
    ar: 'سعداء بمساعدتك. هل هناك أي شيء آخر يمكننا مساعدتك فيه؟',
  },
] as const;

export async function seedSupportMacros(prisma: PrismaClient): Promise<number> {
  let created = 0;
  for (const [index, macro] of SUPPORT_MACROS.entries()) {
    const exists = await prisma.supportMacro.findUnique({ where: { id: macro.id }, select: { id: true } });
    if (exists) continue;
    await prisma.supportMacro.create({
      data: { id: macro.id, title: macro.title, bodyEn: macro.en, bodyAr: macro.ar, sortOrder: index },
    });
    created += 1;
  }
  return created;
}
