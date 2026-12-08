export function isUniqueConstraintError(error) {
  return error?.code === 'P2002';
}
