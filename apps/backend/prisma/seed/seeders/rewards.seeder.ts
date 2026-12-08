import type { PrismaClient } from '../../../src/generated/prisma/client';

/**
 * Sample rewards catalog (points-architecture.md §11), matching the mobile mock catalog so
 * the app looks the same against the API. The real catalog is business content managed from
 * the admin panel, so this runs in local, test and staging only.
 *
 * Rows have fixed ids. A missing row is created; an existing row only gets Arabic text where
 * its Arabic is still empty, so a reward edited in the admin panel is never overwritten.
 */

type Text = { en: string; ar: string };
type Lines = { en: string[]; ar: string[] };

type SampleReward = {
  id: string;
  category: 'LEARN' | 'ATTEND' | 'CAREER' | 'COMMUNITY';
  kind: 'COURSE' | 'TICKET' | 'HIGHLIGHT' | 'REPORT' | 'COMMUNITY';
  title: Text;
  description: Text;
  cost: number;
  benefits: Lines;
  steps: Lines;
  note: Text;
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
    benefits: {
      en: [
        '10% discount on all eligible courses',
        'Valid for 3 months from redemption',
        'Can be used once per account',
      ],
      ar: ['خصم 10% على جميع الدورات المؤهلة', 'صالح لمدة 3 أشهر من تاريخ الاستبدال', 'يُستخدم مرة واحدة لكل حساب'],
    },
    steps: {
      en: ['Spend the points', 'Receive your discount code', 'Use it during checkout'],
      ar: ['استبدل النقاط', 'استلم رمز الخصم', 'استخدمه عند الدفع'],
    },
    note: {
      en: 'This reward is valid for selected courses only. Check the details before redeeming.',
      ar: 'هذه المكافأة صالحة لدورات مختارة فقط. راجع التفاصيل قبل الاستبدال.',
    },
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
    benefits: {
      en: ['One standard ticket to a partner event', 'Valid for events in the next 6 months'],
      ar: ['تذكرة عادية واحدة لفعالية شريكة', 'صالحة للفعاليات خلال الأشهر الستة القادمة'],
    },
    steps: {
      en: ['Spend the points', 'Pick an eligible event', 'Show your code at the entrance'],
      ar: ['استبدل النقاط', 'اختر فعالية مؤهلة', 'اعرض الرمز عند الدخول'],
    },
    note: {
      en: 'Subject to availability. Tickets are non-transferable.',
      ar: 'حسب التوفر. التذاكر غير قابلة للتحويل.',
    },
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
    benefits: {
      en: ['Higher placement in talent search for 7 days', 'A "Highlighted" label on your profile while it runs'],
      ar: ['ظهور أعلى في البحث عن الكفاءات لمدة 7 أيام', 'وسم «مُبرز» على ملفك طوال المدة'],
    },
    steps: {
      en: ['Spend the points', 'Your highlight starts immediately'],
      ar: ['استبدل النقاط', 'يبدأ الإبراز فورًا'],
    },
    note: {
      en: 'A highlight cannot be paused once started. It does not change your verification status.',
      ar: 'لا يمكن إيقاف الإبراز بعد بدئه، ولا يغيّر حالة التوثيق في ملفك.',
    },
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
    benefits: {
      en: ['Full PDF report download', 'Quarterly data updates'],
      ar: ['تنزيل التقرير الكامل بصيغة PDF', 'تحديثات ربع سنوية للبيانات'],
    },
    steps: {
      en: ['Spend the points', 'Download from your email'],
      ar: ['استبدل النقاط', 'نزّله من بريدك الإلكتروني'],
    },
    note: { en: 'For personal professional use only.', ar: 'للاستخدام المهني الشخصي فقط.' },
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
    benefits: { en: ['Invitations to private industry meetups'], ar: ['دعوات إلى لقاءات خاصة في القطاع'] },
    steps: { en: ['Available soon'], ar: ['متاح قريبًا'] },
    note: { en: 'Launching later this year.', ar: 'يُطلق لاحقًا هذا العام.' },
    available: false,
  },
];

/**
 * Creates the missing sample rewards and fills empty Arabic text on existing ones.
 * Returns how many rows were created and how many got Arabic text.
 */
export async function seedSampleRewards(prisma: PrismaClient): Promise<{ created: number; translated: number }> {
  let created = 0;
  let translated = 0;
  for (const reward of SAMPLE_REWARDS) {
    const existing = await prisma.reward.findUnique({
      where: { id: reward.id },
      select: { titleAr: true, descriptionAr: true, benefitsAr: true, stepsAr: true, noteAr: true },
    });
    if (existing) {
      const fill = {
        ...(existing.titleAr ? {} : { titleAr: reward.title.ar }),
        ...(existing.descriptionAr ? {} : { descriptionAr: reward.description.ar }),
        ...(existing.benefitsAr.length > 0 ? {} : { benefitsAr: reward.benefits.ar }),
        ...(existing.stepsAr.length > 0 ? {} : { stepsAr: reward.steps.ar }),
        ...(existing.noteAr ? {} : { noteAr: reward.note.ar }),
      };
      if (Object.keys(fill).length > 0) {
        await prisma.reward.update({ where: { id: reward.id }, data: fill });
        translated += 1;
      }
      continue;
    }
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
        benefitsEn: reward.benefits.en,
        benefitsAr: reward.benefits.ar,
        stepsEn: reward.steps.en,
        stepsAr: reward.steps.ar,
        noteEn: reward.note.en,
        noteAr: reward.note.ar,
        available: reward.available,
        requiredLevel: reward.requiredLevel ?? null,
        stock: reward.stock ?? null,
        partner: reward.partner ?? null,
        highlightDays: reward.highlightDays ?? null,
      },
    });
    created += 1;
  }
  return { created, translated };
}
