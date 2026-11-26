const rank = { viewer: 0, editor: 1, admin: 2 };

export function authorizePacking(identity, account, minimum) {
  if (!identity) return { status: 401, role: null };
  if (minimum === 'viewer') return { status: 200, role: account?.active === 1 && account.role in rank ? account.role : 'viewer' };
  if (!account || account.active !== 1 || !(account.role in rank) || rank[account.role] < rank[minimum]) {
    return { status: 403, role: null };
  }
  return { status: 200, role: account.role };
}
