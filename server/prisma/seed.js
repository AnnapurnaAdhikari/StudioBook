import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/password.js';
import { ROLES } from '../src/constants.js';

const prisma = new PrismaClient();

const demoUsers = [
  {
    name: 'Ava Thompson',
    email: 'staff@studio.test',
    password: 'StudioStaff123!',
    role: ROLES.STAFF,
  },
  {
    name: 'Marcus Lee',
    email: 'instructor@studio.test',
    password: 'Instructor123!',
    role: ROLES.INSTRUCTOR,
  },
  {
    name: 'Priya Nair',
    email: 'priya@studio.test',
    password: 'Instructor123!',
    role: ROLES.INSTRUCTOR,
  },
  {
    name: 'Diego Alvarez',
    email: 'diego@studio.test',
    password: 'Instructor123!',
    role: ROLES.INSTRUCTOR,
  },
];

const demoClasses = [
  {
    title: 'Morning Ballet',
    description: 'Classical barre and centre work for returning dancers. Bring soft shoes.',
    discipline: 'Ballet',
    defaultDuration: 60,
    defaultCapacity: 12,
  },
  {
    title: 'Power Pilates',
    description: 'A brisk reformer-inspired mat sequence focused on core strength and control.',
    discipline: 'Pilates',
    defaultDuration: 45,
    defaultCapacity: 14,
  },
  {
    title: 'Contemporary Flow',
    description: 'Expressive floorwork and travelling sequences for intermediate movers.',
    discipline: 'Contemporary',
    defaultDuration: 75,
    defaultCapacity: 10,
  },
  {
    title: 'Sunrise Yoga',
    description: 'A slow, breath-led vinyasa to start the day. Mats provided.',
    discipline: 'Yoga',
    defaultDuration: 60,
    defaultCapacity: 16,
  },
  {
    title: 'Kids Hip Hop',
    description: 'High-energy choreography for ages 8–12, ending with a short freestyle circle.',
    discipline: 'Street',
    defaultDuration: 45,
    defaultCapacity: 18,
  },
];

async function main() {
  for (const demo of demoUsers) {
    const passwordHash = await hashPassword(demo.password);
    await prisma.user.upsert({
      where: { email: demo.email },
      update: {
        name: demo.name,
        role: demo.role,
        passwordHash,
      },
      create: {
        name: demo.name,
        email: demo.email,
        role: demo.role,
        passwordHash,
      },
    });
    console.log(`  ${demo.role.padEnd(10)} ${demo.email}`);
  }

  console.log('\nClasses:');
  for (const demo of demoClasses) {
    const existing = await prisma.class.findFirst({ where: { title: demo.title } });
    if (existing) {
      await prisma.class.update({ where: { id: existing.id }, data: demo });
    } else {
      await prisma.class.create({ data: demo });
    }
    console.log(`  ${demo.discipline.padEnd(14)} ${demo.title}`);
  }

  console.log('\nSeed complete. Demo passwords:');
  console.log('  staff@studio.test      StudioStaff123!');
  console.log('  instructor@studio.test Instructor123!');
  console.log('\nAdditional instructors use Instructor123! as well.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
