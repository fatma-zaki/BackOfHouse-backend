import type { PrismaClient } from '../../../src/generated/prisma/client';

/**
 * Sample rewards catalog (points-architecture.md §11), matching the mobile mock catalog so
 * the app looks the same against the API. The real catalog is business content managed from
 * the admin panel, so this runs in local, test and staging only.
 *
 * Rows have fixed ids and are create-only: a reward edited in the admin panel is never
 * overwritten by a later seed. Benefits, steps and note are single-language columns today,
 * so they are seeded in English.
 */

type SampleReward = {
  id: string;
  category: 'LEARN' | 'ATTEND' | 'CAREER' | 'COMMUNITY';
  kind: 'COURSE' | 'TICKET' | 'HIGHLIGHT' | 'REPORT' | 'COMMUNITY';
  title: { en: string; ar: string };
  description: { en: string; ar: string };
  cost: number;
  benefits: string[];
  steps: string[];
  note: string;
  available: boolean;
  requiredLevel?: number;
  stock?: number;
  partner?: string;
  highlightDays?: number;
};

export const SAMPLE_REWARDS: readonly SampleReward[] = [
  {
    id: '0193f5a0-0000-7000-8000-000000000001',
    category: 'LEARN',
    kind: 'COURSE',
    title: { en: '10% Off on Professional Courses', ar: 'خصم 10% على الدورات الاحترافية' },
    description: {
      en: 'Get 10% discount on eligible professional courses and enhance your skills with top industry experts.',
      ar: 'احصل على خصم 10% على الدورات الاحترافية المؤهلة وطوّر مهاراتك مع نخبة خبراء القطاع.',
    },
    cost: 100,
    benefits: [
      '10% discount on all eligible courses',
      'Valid for 3 months from redemption',
      'Can be used once per account',
    ],
    steps: ['Spend the points', 'Receive your discount code', 'Use it during checkout'],
    note: 'This reward is valid for selected courses only. Check the details before redeeming.',
    available: true,
  },
  {
    id: '0193f5a0-0000-7000-8000-000000000002',
    category: 'ATTEND',
    kind: 'TICKET',
    title: { en: 'Free Event Ticket', ar: 'تذكرة فعالية مجانية' },
    description: {
      en: 'Attend a partner industry event of your choice, on us.',
      ar: 'احضر فعالية من فعاليات شركائنا تختارها أنت، على حسابنا.',
    },
    cost: 250,
    benefits: ['One standard ticket to a partner event', 'Valid for events in the next 6 months'],
    steps: ['Spend the points', 'Pick an eligible event', 'Show your code at the entrance'],
    note: 'Subject to availability. Tickets are non-transferable.',
    available: true,
    stock: 20,
  },
  {
    id: '0193f5a0-0000-7000-8000-000000000003',
    category: 'CAREER',
    kind: 'HIGHLIGHT',
    title: { en: 'Profile Highlight (7 days)', ar: 'إبراز الملف الشخصي (7 أيام)' },
    description: {
      en: 'Stand out to companies searching for talent, using the points you have earned.',
      ar: 'اجعل ملفك أوضح للشركات التي تبحث عن الكفاءات باستخدام النقاط التي جمعتها.',
    },
    cost: 300,
    benefits: ['Higher placement in talent search for 7 days', 'A "Highlighted" label on your profile while it runs'],
    steps: ['Spend the points', 'Your highlight starts immediately'],
    note: 'A highlight cannot be paused once started. It does not change your verification status.',
    available: true,
    highlightDays: 7,
  },
  {
    id: '0193f5a0-0000-7000-8000-000000000004',
    category: 'LEARN',
    kind: 'REPORT',
    title: { en: 'Industry Report', ar: 'تقرير القطاع' },
    description: {
      en: "The latest data on Saudi Arabia's events market: growth, segments and investment.",
      ar: 'أحدث بيانات سوق الفعاليات في السعودية: النمو والقطاعات والاستثمار.',
    },
    cost: 500,
    benefits: ['Full PDF report download', 'Quarterly data updates'],
    steps: ['Spend the points', 'Download from your email'],
    note: 'For personal professional use only.',
    available: true,
    requiredLevel: 2,
  },
  {
    id: '0193f5a0-0000-7000-8000-000000000005',
    category: 'COMMUNITY',
    kind: 'COMMUNITY',
    title: { en: 'Exclusive Networking Access', ar: 'وصول حصري للقاءات المهنية' },
    description: {
      en: 'Attend private meetups hosted by senior production professionals.',
      ar: 'احضر لقاءات خاصة يستضيفها كبار محترفي الإنتاج.',
    },
    cost: 400,
    benefits: ['Invitations to private industry meetups'],
    steps: ['Available soon'],
    note: 'Launching later this year.',
    available: false,
  },
];

/** Creates the sample rewards that do not exist yet. Returns how many were created. */
export async function seedSampleRewards(prisma: PrismaClient): Promise<number> {
  let created = 0;
  for (const reward of SAMPLE_REWARDS) {
    const exists = await prisma.reward.findUnique({ where: { id: reward.id }, select: { id: true } });
    if (exists) continue;
    await prisma.reward.create({
      data: {
        id: reward.id,
        category: reward.category,
        kind: reward.kind,
        titleEn: reward.title.en,
        titleAr: reward.title.ar,
        descriptionEn: reward.description.en,
        descriptionAr: reward.description.ar,
        cost: reward.cost,
        benefits: reward.benefits,
        steps: reward.steps,
        note: reward.note,
        available: reward.available,
        requiredLevel: reward.requiredLevel ?? null,
        stock: reward.stock ?? null,
        partner: reward.partner ?? null,
        highlightDays: reward.highlightDays ?? null,
      },
    });
    created += 1;
  }
  return created;
}
