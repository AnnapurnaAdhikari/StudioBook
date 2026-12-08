import { prisma } from '../lib/prisma.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { parseDateOnly } from '../utils/dates.js';
import { isUniqueConstraintError } from '../utils/prismaErrors.js';

function serializeMember(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    membershipExpiry: row.membershipExpiry,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function withParsedExpiry(data) {
  if (data.membershipExpiry === undefined) return data;
  return { ...data, membershipExpiry: parseDateOnly(data.membershipExpiry) };
}

export async function listMembers() {
  const members = await prisma.member.findMany({ orderBy: { name: 'asc' } });
  return members.map(serializeMember);
}

export async function getMember(id) {
  const member = await prisma.member.findUnique({ where: { id } });
  if (!member) throw notFound('Member not found');
  return serializeMember(member);
}

export async function createMember(data) {
  const existing = await prisma.member.findUnique({
    where: { email: data.email },
  });
  if (existing) {
    throw new HttpError(
      409,
      'A member with that email already exists',
      'MEMBER_EMAIL_IN_USE',
    );
  }

  try {
    const member = await prisma.member.create({ data: withParsedExpiry(data) });
    return serializeMember(member);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(
        409,
        'A member with that email already exists',
        'MEMBER_EMAIL_IN_USE',
      );
    }
    throw error;
  }
}

export async function updateMember(id, data) {
  const existing = await prisma.member.findUnique({ where: { id } });
  if (!existing) throw notFound('Member not found');

  try {
    const member = await prisma.member.update({
      where: { id },
      data: withParsedExpiry(data),
    });
    return serializeMember(member);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(
        409,
        'A member with that email already exists',
        'MEMBER_EMAIL_IN_USE',
      );
    }
    throw error;
  }
}
