import { PrismaClient, type Prisma, type Role, type Trainer } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { addDays, setHours, setMinutes, startOfDay } from 'date-fns';
import fs from 'fs';
import path from 'path';

const prisma = new PrismaClient();

// Sample photos (Unsplash license: free to use). Replace them from the admin portal any time.
const unsplash = (id: string) => `https://images.unsplash.com/photo-${id}?w=800&q=75&auto=format&fit=crop`;
const SAMPLE_TRAINER_PHOTOS: Record<string, string> = {
  'marco@activgym.com': unsplash('1567013127542-490d757e51fc'),
  'bea@activgym.com': unsplash('1594381898411-846e7d193883'),
  'jon@activgym.com': unsplash('1517438322307-e67111335449'),
};
const SAMPLE_PRODUCT_PHOTOS: Record<string, string> = {
  'Bottled Water 500ml': unsplash('1523362628745-0c100150b504'),
  'Sports Drink': unsplash('1610824352934-c10d87b700cc'),
  'Whey Protein Shake': unsplash('1579722821273-0f6c7d44362f'),
  'Pre-Workout (single serve)': unsplash('1593095948071-474c5cc2989d'),
  'Protein Bar': unsplash('1622484212850-eb596d769edc'),
  'Lifting Gloves': unsplash('1584735935682-2f2b69dff9d2'),
  'PEAKFORM Towel': 'local:peakform-towel.jpg',
};

const SAMPLE_GALLERY: { id: string; category: string; caption: string }[] = [
  { id: '1534438327276-14e5300c3a48', category: 'Facility', caption: 'The free-weights floor' },
  { id: '1576678927484-cc907957088c', category: 'Facility', caption: 'Full dumbbell range up to 50 kg' },
  { id: '1620188467120-5042ed1eb5da', category: 'Facility', caption: 'Competition plates and racks' },
  { id: '1571019613454-1cb2f99b2d8b', category: 'Facility', caption: 'Cardio and functional zone' },
  { id: '1517836357463-d25dfeac3438', category: 'Training', caption: 'Deadlift day' },
  { id: '1541534741688-6078c6bfb5c5', category: 'Training', caption: 'Squat rack session' },
  { id: '1574680096145-d05b474e2155', category: 'Training', caption: 'Building strength, one rep at a time' },
  { id: '1583454110551-21f2fa2afe61', category: 'Training', caption: 'Dumbbell work' },
  { id: '1517438322307-e67111335449', category: 'Classes', caption: 'Boxing Fundamentals pad work' },
  { id: '1571019614242-c5c5dee9f50b', category: 'Classes', caption: 'Coached small-group training' },
  { id: '1548690312-e3b507d8c110', category: 'Classes', caption: 'Battle ropes in HIIT Blast' },
  { id: '1598971639058-fab3c3109a00', category: 'Classes', caption: 'Push-up finisher' },
  { id: '1594882645126-14020914d58d', category: 'Community', caption: 'Sunrise run club' },
  { id: '1599058917212-d750089bc07e', category: 'Community', caption: 'Outdoor conditioning meetup' },
];

/** Copies a bundled sample image into the uploads folder and returns its public path. */
const localSample = (file: string) => {
  const dir = path.resolve(__dirname, '../uploads');
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'samples', file), path.join(dir, `sample-${file}`));
  return `/uploads/sample-${file}`;
};

/** Give demo trainers and products a photo, but never overwrite one that was already set. */
const backfillSamplePhotos = async () => {
  for (const [email, avatar] of Object.entries(SAMPLE_TRAINER_PHOTOS)) {
    await prisma.user.updateMany({ where: { email, avatar: null }, data: { avatar } });
  }
  for (const [name, src] of Object.entries(SAMPLE_PRODUCT_PHOTOS)) {
    const missing = await prisma.product.count({ where: { name, image: null } });
    if (!missing) continue;
    const image = src.startsWith('local:') ? localSample(src.slice(6)) : src;
    await prisma.product.updateMany({ where: { name, image: null }, data: { image } });
  }
  // Only seed the gallery when it's empty, so deleted samples don't come back.
  if (!(await prisma.galleryImage.count())) {
    await prisma.galleryImage.createMany({
      data: SAMPLE_GALLERY.map((g, sortOrder) => ({ url: unsplash(g.id), category: g.category, caption: g.caption, sortOrder })),
    });
  }
};

// Set SEED_DEMO=false to create only the admin account, settings and plans.
const DEMO = process.env.SEED_DEMO !== 'false';

const upsertUser = async (email: string, firstName: string, lastName: string, role: Role, password: string) => {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing;
  return prisma.user.create({
    data: { email, firstName, lastName, role, password: await bcrypt.hash(password, 10), ...(role === 'MEMBER' ? { memberProfile: { create: {} } } : { staffProfile: { create: {} } }) },
  });
};

async function main() {
  if (!(await prisma.gymSettings.findFirst())) {
    await prisma.gymSettings.create({
      data: {
        gymName: 'PEAKFORM',
        tagline: 'Fitness · Strength · Conditioning',
        heroTitle: 'REACH YOUR',
        heroHighlight: 'PEAK FORM.',
        heroSubtitle: 'Expert coaching, high-energy classes and a community that pushes you further — every single day.',
        about:
          'PEAKFORM was built for people who want real results. From first-timers to competitive athletes, our coaches design programs that fit your goals, and our classes keep the energy high.\n\nWe believe fitness should be accessible, measurable and fun. Track your progress, book classes in seconds and check in with a tap of your phone.',
        address: 'Update the address in Admin → Website Content',
        phone: '+63 900 000 0000',
        email: 'hello@peakform.example',
        openingHours: 'Mon–Fri: 5:00 AM – 11:00 PM\nSat–Sun: 7:00 AM – 9:00 PM',
      },
    });
  }

  await upsertUser('admin@activgym.com', 'Gym', 'Admin', 'ADMIN', 'Admin@12345');
  console.log('Admin login: admin@activgym.com / Admin@12345 (change this password after first login)');

  if (!(await prisma.membershipPlan.count())) {
    await prisma.membershipPlan.createMany({
      data: [
        { name: 'Day Pass', type: 'DAY_PASS', price: 150, duration: 1, description: 'Full gym access for one day.', benefits: 'Full gym floor access\nLocker room & showers' },
        { name: 'Monthly', type: 'MONTHLY', price: 1500, duration: 30, description: 'Flexible month-to-month training.', benefits: 'Unlimited gym access\nUnlimited group classes\nMember app & QR check-in\nProgress tracking' },
        { name: 'Quarterly', type: 'QUARTERLY', price: 4000, duration: 90, description: 'Three months of commitment, better value.', benefits: 'Everything in Monthly\n1 free PT assessment\nSave ₱500 vs monthly' },
        { name: 'Annual', type: 'ANNUAL', price: 14000, duration: 365, description: 'Our best value for dedicated athletes.', benefits: 'Everything in Quarterly\n4 free PT sessions\nFree PEAKFORM towel\nSave ₱4,000 vs monthly' },
      ],
    });
  }

  if (!DEMO) return;

  await upsertUser('frontdesk@activgym.com', 'Front', 'Desk', 'RECEPTIONIST', 'Staff@12345');

  const trainerData = [
    { email: 'marco@activgym.com', first: 'Marco', last: 'Reyes', position: 'Head Coach', specialties: 'Strength & Conditioning, Powerlifting', certs: 'NSCA-CSCS', exp: 9, bio: 'Marco builds strong foundations: efficient technique, progressive overload and sustainable habits.' },
    { email: 'bea@activgym.com', first: 'Bea', last: 'Santos', position: 'Group Fitness Coach', specialties: 'HIIT, Yoga, Mobility', certs: 'ACE-GFI, RYT-200', exp: 6, bio: 'Bea brings the energy to every class and makes sure you leave moving better than you arrived.' },
    { email: 'jon@activgym.com', first: 'Jon', last: 'Cruz', position: 'Combat Coach', specialties: 'Boxing, Muay Thai, Fat Loss', certs: 'NASM-CPT', exp: 7, bio: 'Jon combines combat sports with conditioning for workouts that are as fun as they are tough.' },
  ];
  const trainers: Trainer[] = [];
  for (const t of trainerData) {
    const u = await upsertUser(t.email, t.first, t.last, 'TRAINER', 'Trainer@12345');
    const sp = await prisma.staffProfile.update({ where: { userId: u.id }, data: { position: t.position, bio: t.bio }, include: { trainer: true } });
    trainers.push(sp.trainer ?? (await prisma.trainer.create({ data: { staffProfileId: sp.id, specialties: t.specialties, certifications: t.certs, experience: t.exp } })));
  }

  if (!(await prisma.class.count())) {
    const templates = [
      { name: 'HIIT Blast', type: 'HIIT', trainer: 1, hour: 6, min: 30, duration: 45, capacity: 20, description: 'High-intensity intervals to torch calories and build engine.' },
      { name: 'Strength Lab', type: 'Strength', trainer: 0, hour: 18, min: 0, duration: 60, capacity: 12, description: 'Coached barbell work focused on the big lifts.' },
      { name: 'Boxing Fundamentals', type: 'Boxing', trainer: 2, hour: 19, min: 30, duration: 60, capacity: 16, description: 'Footwork, combos and pad work for all levels.' },
      { name: 'Flow Yoga', type: 'Yoga', trainer: 1, hour: 8, min: 0, duration: 60, capacity: 18, description: 'Mobility and breath-led flow to recover and reset.' },
    ];
    const today = startOfDay(new Date());
    const rows: Prisma.ClassCreateManyInput[] = [];
    for (let d = 1; d <= 14; d++) {
      const day = addDays(today, d);
      templates.forEach((t, i) => {
        if ((d + i) % 2 === 0 || t.type === 'HIIT') {
          rows.push({ name: t.name, type: t.type, description: t.description, trainerId: trainers[t.trainer].id, duration: t.duration, capacity: t.capacity, schedule: setMinutes(setHours(day, t.hour), t.min) });
        }
      });
    }
    await prisma.class.createMany({ data: rows });
  }

  if (!(await prisma.product.count())) {
    await prisma.product.createMany({
      data: [
        { name: 'Bottled Water 500ml', category: 'Drinks', price: 25, stock: 120 },
        { name: 'Sports Drink', category: 'Drinks', price: 55, stock: 48 },
        { name: 'Whey Protein Shake', category: 'Supplements', price: 120, stock: 30 },
        { name: 'Pre-Workout (single serve)', category: 'Supplements', price: 80, stock: 4 },
        { name: 'Protein Bar', category: 'Snacks', price: 95, stock: 40 },
        { name: 'PEAKFORM Towel', category: 'Merch', price: 350, stock: 15 },
        { name: 'Lifting Gloves', category: 'Gear', price: 650, stock: 8 },
      ],
    });
  }

  const member = await upsertUser('member@activgym.com', 'Alex', 'Rivera', 'MEMBER', 'Member@12345');
  const mp = await prisma.memberProfile.findUniqueOrThrow({ where: { userId: member.id } });
  if (!(await prisma.membership.count({ where: { memberProfileId: mp.id } }))) {
    const plan = await prisma.membershipPlan.findFirstOrThrow({ where: { type: 'MONTHLY' } });
    const start = new Date();
    await prisma.membership.create({
      data: {
        memberProfileId: mp.id,
        membershipPlanId: plan.id,
        startDate: start,
        endDate: addDays(start, plan.duration),
        payments: { create: { amount: plan.price, method: 'CASH', status: 'PAID', paidAt: start, notes: 'Seed data' } },
      },
    });
  }
  await backfillSamplePhotos();
  console.log('Demo logins: frontdesk@activgym.com / Staff@12345, marco@activgym.com / Trainer@12345, member@activgym.com / Member@12345');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
