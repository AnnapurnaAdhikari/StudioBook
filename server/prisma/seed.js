import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/password.js';
import { ROLES } from '../src/constants.js';
import { addDays, toDateOnly } from '../src/utils/dates.js';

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

const demoRooms = ['Studio A', 'Studio B', 'Studio C'];

// Memberships are dated relative to the seed run. One member is deliberately
// expired so the booking rejection rule is easy to demonstrate, and another
// expires inside the seven-day alert window so the alerts area has content.
const demoMembers = [
  { name: 'Priya Shah', email: 'priya.shah@example.test', expiryOffset: 45 },
  { name: 'Jonas Weber', email: 'jonas.weber@example.test', expiryOffset: 12 },
  { name: 'Amara Okafor', email: 'amara.okafor@example.test', expiryOffset: 90 },
  { name: 'Luis Romero', email: 'luis.romero@example.test', expiryOffset: 3 },
  { name: 'Hannah Kim', email: 'hannah.kim@example.test', expiryOffset: 180 },
  { name: 'Owen Clarke', email: 'owen.clarke@example.test', expiryOffset: -5 },
];

// Dates are relative to the day the seed runs so the demo always has an
// upcoming week of sessions. Times are studio wall-clock time (UTC).
const demoSessionPlan = [
  { dayOffset: 1, startTime: '09:00', title: 'Morning Ballet', room: 'Studio A', instructor: 'instructor@studio.test' },
  { dayOffset: 1, startTime: '18:30', title: 'Power Pilates', room: 'Studio B', instructor: 'priya@studio.test' },
  { dayOffset: 2, startTime: '07:30', title: 'Sunrise Yoga', room: 'Studio A', instructor: 'diego@studio.test' },
  { dayOffset: 2, startTime: '19:00', title: 'Contemporary Flow', room: 'Studio C', instructor: 'priya@studio.test' },
  { dayOffset: 3, startTime: '09:00', title: 'Morning Ballet', room: 'Studio A', instructor: 'instructor@studio.test' },
  { dayOffset: 3, startTime: '16:30', title: 'Kids Hip Hop', room: 'Studio B', instructor: 'diego@studio.test' },
  { dayOffset: 4, startTime: '18:30', title: 'Power Pilates', room: 'Studio B', instructor: 'priya@studio.test' },
  {
    dayOffset: 5,
    startTime: '07:30',
    title: 'Sunrise Yoga',
    room: 'Studio A',
    instructor: 'diego@studio.test',
    duration: 75,
    capacity: 20,
  },
  { dayOffset: 5, startTime: '19:00', title: 'Contemporary Flow', room: 'Studio C', instructor: 'priya@studio.test' },
  { dayOffset: 6, startTime: '10:00', title: 'Morning Ballet', room: 'Studio A', instructor: 'instructor@studio.test' },
  { dayOffset: 7, startTime: '18:00', title: 'Kids Hip Hop', room: 'Studio C', instructor: 'diego@studio.test' },
];

const ACTIVE_SEED_STATUSES = ['BOOKED', 'WAITLISTED'];

// Idempotent demo booking. Status changes are recorded as events so the Goal 9
// history has a believable starting point, while reruns leave existing rows
// untouched (including their original timestamps).
async function ensureDemoBooking({ memberId, sessionId, status, bookedAt, actorId }) {
  const existing = await prisma.booking.findFirst({
    where: { memberId, sessionId },
  });
  if (existing) return false;

  const active = ACTIVE_SEED_STATUSES.includes(status);
  const booking = await prisma.booking.create({
    data: {
      memberId,
      sessionId,
      status,
      activeSlot: active ? 1 : null,
      bookedAt,
      cancelledAt: status === 'CANCELLED' ? bookedAt : null,
      settledAt: ['ATTENDED', 'NO_SHOW'].includes(status) ? bookedAt : null,
    },
  });

  await prisma.bookingEvent.create({
    data: {
      bookingId: booking.id,
      type: 'CREATED',
      toStatus: active ? status : 'BOOKED',
      actorId,
    },
  });
  if (!active) {
    await prisma.bookingEvent.create({
      data: {
        bookingId: booking.id,
        type: 'STATUS_CHANGED',
        fromStatus: 'BOOKED',
        toStatus: status,
        actorId,
      },
    });
  }
  return true;
}

async function main() {
  let staffUser = null;
  for (const demo of demoUsers) {
    const passwordHash = await hashPassword(demo.password);
    const user = await prisma.user.upsert({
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
    if (demo.role === 'STAFF') staffUser = user;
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

  console.log('\nRooms:');
  const roomIds = {};
  for (const name of demoRooms) {
    const room = await prisma.room.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    roomIds[name] = room.id;
    console.log(`  ${name}`);
  }

  const classRows = await prisma.class.findMany({
    where: { title: { in: demoClasses.map((demo) => demo.title) } },
    select: { id: true, title: true, defaultDuration: true, defaultCapacity: true },
  });
  const classIds = Object.fromEntries(classRows.map((row) => [row.title, row.id]));
  const instructorRows = await prisma.user.findMany({
    where: { role: ROLES.INSTRUCTOR },
    select: { id: true, email: true },
  });
  const instructorIds = Object.fromEntries(
    instructorRows.map((row) => [row.email, row.id]),
  );

  const today = toDateOnly(new Date());
  console.log('\nSessions (next seven days):');
  for (const demo of demoSessionPlan) {
    const date = addDays(today, demo.dayOffset);
    const classRow = classRows.find((row) => row.title === demo.title);

    const existing = await prisma.session.findFirst({
      where: { classId: classIds[demo.title], date, startTime: demo.startTime },
    });
    if (existing) {
      console.log(`  kept    ${demo.title.padEnd(18)} ${date.toISOString().slice(0, 10)} ${demo.startTime}`);
      continue;
    }

    await prisma.session.create({
      data: {
        classId: classIds[demo.title],
        roomId: roomIds[demo.room],
        primaryInstructorId: instructorIds[demo.instructor],
        date,
        startTime: demo.startTime,
        duration: demo.duration ?? classRow.defaultDuration,
        capacity: demo.capacity ?? classRow.defaultCapacity,
      },
    });
    console.log(
      `  created ${demo.title.padEnd(18)} ${date.toISOString().slice(0, 10)} ${demo.startTime} ${demo.room}`,
    );
  }
  if (demoSessionPlan.length === 0) console.log('  none');

  console.log('\nMembers:');
  const todayForMembers = toDateOnly(new Date());
  for (const demo of demoMembers) {
    const membershipExpiry = addDays(todayForMembers, demo.expiryOffset);
    const member = await prisma.member.upsert({
      where: { email: demo.email },
      update: { name: demo.name, membershipExpiry },
      create: {
        name: demo.name,
        email: demo.email,
        membershipExpiry,
      },
    });
    console.log(
      `  ${demo.name.padEnd(16)} expires ${membershipExpiry.toISOString().slice(0, 10)}`,
    );
    demo.id = member.id;
  }

  // Seed bookings across several classes and statuses so the Goal 6 search
  // screen has real content on a fresh database. Capacity stays consistent:
  // only BOOKED rows count, and settled seats are released.
  const sessionsByPlan = [];
  for (const demo of demoSessionPlan) {
    sessionsByPlan.push(
      await prisma.session.findFirst({
        where: {
          classId: classIds[demo.title],
          date: addDays(todayForMembers, demo.dayOffset),
          startTime: demo.startTime,
        },
      }),
    );
  }

  const pastDate = addDays(todayForMembers, -2);
  let pastSession = await prisma.session.findFirst({
    where: {
      classId: classIds['Morning Ballet'],
      date: pastDate,
      startTime: '09:00',
    },
  });
  if (!pastSession) {
    pastSession = await prisma.session.create({
      data: {
        classId: classIds['Morning Ballet'],
        roomId: roomIds['Studio A'],
        primaryInstructorId: instructorIds['instructor@studio.test'],
        date: pastDate,
        startTime: '09:00',
        duration: 60,
        capacity: 12,
      },
    });
  }

  // Older sessions with settled bookings give the Goal 8 dashboard a real
  // eight-week attendance trend on a fresh database. The seed stays idempotent:
  // a session is matched by class/date/time and a booking by member + session.
  const attendanceHistoryPlan = [
    {
      dayOffset: -9,
      title: 'Power Pilates',
      room: 'Studio B',
      instructor: 'priya@studio.test',
      startTime: '18:30',
      rows: [
        { memberIndexes: [2, 3], status: 'ATTENDED' },
        { memberIndexes: [4], status: 'NO_SHOW' },
        { memberIndexes: [0], status: 'CANCELLED' },
      ],
    },
    {
      dayOffset: -16,
      title: 'Sunrise Yoga',
      room: 'Studio A',
      instructor: 'diego@studio.test',
      startTime: '07:30',
      rows: [
        { memberIndexes: [1, 2], status: 'ATTENDED' },
        { memberIndexes: [3], status: 'NO_SHOW' },
      ],
    },
    {
      dayOffset: -23,
      title: 'Contemporary Flow',
      room: 'Studio C',
      instructor: 'priya@studio.test',
      startTime: '19:00',
      rows: [
        { memberIndexes: [0, 4], status: 'ATTENDED' },
        { memberIndexes: [1], status: 'NO_SHOW' },
      ],
    },
    {
      dayOffset: -30,
      title: 'Morning Ballet',
      room: 'Studio A',
      instructor: 'instructor@studio.test',
      startTime: '09:00',
      rows: [
        { memberIndexes: [2, 3, 4], status: 'ATTENDED' },
        { memberIndexes: [0], status: 'NO_SHOW' },
      ],
    },
    {
      dayOffset: -37,
      title: 'Kids Hip Hop',
      room: 'Studio C',
      instructor: 'diego@studio.test',
      startTime: '16:30',
      rows: [
        { memberIndexes: [1, 2], status: 'ATTENDED' },
        { memberIndexes: [3], status: 'CANCELLED' },
      ],
    },
  ];

  const historyEntries = [];
  console.log('\nAttendance history:');
  for (const entry of attendanceHistoryPlan) {
    const date = addDays(todayForMembers, entry.dayOffset);
    let session = await prisma.session.findFirst({
      where: {
        classId: classIds[entry.title],
        date,
        startTime: entry.startTime,
      },
    });
    if (!session) {
      const classRow = classRows.find((row) => row.title === entry.title);
      session = await prisma.session.create({
        data: {
          classId: classIds[entry.title],
          roomId: roomIds[entry.room],
          primaryInstructorId: instructorIds[entry.instructor],
          date,
          startTime: entry.startTime,
          duration: classRow.defaultDuration,
          capacity: classRow.defaultCapacity,
        },
      });
    }
    historyEntries.push({ session, rows: entry.rows });
    console.log(
      `  ${entry.title.padEnd(18)} ${date.toISOString().slice(0, 10)} ${entry.startTime}`,
    );
  }

  const bookingPlan = [
    { session: sessionsByPlan[0], memberIndexes: [0, 1, 2, 3], status: 'BOOKED' },
    { session: sessionsByPlan[1], memberIndexes: [2, 3], status: 'BOOKED' },
    { session: sessionsByPlan[2], memberIndexes: [0], status: 'BOOKED' },
    { session: sessionsByPlan[3], memberIndexes: [3], status: 'BOOKED' },
    { session: sessionsByPlan[0], memberIndexes: [4], status: 'CANCELLED' },
    { session: pastSession, memberIndexes: [0, 1], status: 'ATTENDED' },
    { session: pastSession, memberIndexes: [2], status: 'NO_SHOW' },
  ];
  for (const entry of historyEntries) {
    for (const row of entry.rows) {
      bookingPlan.push({
        session: entry.session,
        memberIndexes: row.memberIndexes,
        status: row.status,
      });
    }
  }

  const baseTime = Date.now();
  let bookingOrder = 0;
  let createdBookings = 0;
  for (const entry of bookingPlan) {
    if (!entry.session) continue;
    for (const memberIndex of entry.memberIndexes) {
      bookingOrder += 1;
      const member = demoMembers[memberIndex];
      if (!member) continue;
      const created = await ensureDemoBooking({
        memberId: member.id,
        sessionId: entry.session.id,
        status: entry.status,
        bookedAt: new Date(baseTime - (bookingPlan.length * 4 - bookingOrder) * 60 * 1000),
        actorId: staffUser?.id,
      });
      if (created) createdBookings += 1;
    }
  }

  const touchedSessionIds = [
    ...new Set(bookingPlan.map((entry) => entry.session?.id).filter(Boolean)),
  ];
  for (const sessionId of touchedSessionIds) {
    const booked = await prisma.booking.count({
      where: { sessionId, status: 'BOOKED' },
    });
    await prisma.session.update({
      where: { id: sessionId },
      data: { bookedCount: booked },
    });
  }
  console.log(
    `\nBookings: ${createdBookings} created across ${touchedSessionIds.length} sessions (existing bookings kept)`,
  );

  // A staff note on the first session makes the append-only timeline visible in
  // the demo. Reruns keep the existing note instead of duplicating it.
  if (staffUser && sessionsByPlan[0]) {
    const noteTarget = await prisma.booking.findFirst({
      where: { sessionId: sessionsByPlan[0].id },
      orderBy: [{ bookedAt: 'asc' }, { id: 'asc' }],
      include: { member: { select: { name: true } } },
    });
    if (noteTarget) {
      const existingNote = await prisma.bookingEvent.findFirst({
        where: { bookingId: noteTarget.id, type: 'NOTE' },
      });
      if (!existingNote) {
        await prisma.bookingEvent.create({
          data: {
            bookingId: noteTarget.id,
            type: 'NOTE',
            note: `${noteTarget.member.name} asked to be near the mirror for this class.`,
            actorId: staffUser.id,
          },
        });
        console.log(`  noted    ${noteTarget.member.name} on the first session`);
      }
    }
  }

  // Give the instructor timetable a co-taught example out of the box.
  console.log('\nCo-instructors:');
  const coTeachingPlan = [
    { plan: demoSessionPlan[0], email: 'priya@studio.test' },
    { plan: demoSessionPlan[1], email: 'diego@studio.test' },
  ];
  for (const entry of coTeachingPlan) {
    if (!entry.plan) continue;
    const date = addDays(todayForMembers, entry.plan.dayOffset);
    const session = await prisma.session.findFirst({
      where: {
        classId: classIds[entry.plan.title],
        date,
        startTime: entry.plan.startTime,
      },
    });
    const instructorId = instructorIds[entry.email];
    if (!session || !instructorId || instructorId === session.primaryInstructorId) {
      continue;
    }

    await prisma.sessionInstructor.upsert({
      where: { sessionId_instructorId: { sessionId: session.id, instructorId } },
      update: {},
      create: { sessionId: session.id, instructorId },
    });
    console.log(
      `  ${entry.email.padEnd(24)} co-teaches ${entry.plan.title} on ${date.toISOString().slice(0, 10)} ${entry.plan.startTime}`,
    );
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
