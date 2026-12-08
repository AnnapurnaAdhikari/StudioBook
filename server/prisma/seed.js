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
