export async function adminApiResponse(operation) {
  try { return await operation(); }
  catch (error) {
    console.error('Admin API failed', error);
    return Response.json({ error: '管理情報を処理できませんでした。時間をおいて再試行してください' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}

export async function parseAdminInput(request) {
  try {
    const input = await request.json();
    if (input && typeof input === 'object' && !Array.isArray(input)) return input;
  } catch {}
  return Response.json({ error: '入力形式が正しくありません' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
}
