export function rankMembers(uids, accounts) {
  const rows = [];
  for (const uid of uids) {
    const account = accounts.get(uid);
    if (account?.enabled === false) continue;
    rows.push({
      uid, name: account?.realName || '姓名待匯入',
      points: account?.balance ?? 0, attendance: account?.attendanceCount ?? 0
    });
  }
  rows.sort((a,b) => b.points - a.points || a.name.localeCompare(b.name,'zh-Hant') || a.uid.localeCompare(b.uid));
  rows.forEach((row,index) => {
    row.rank = index && row.points === rows[index-1].points ? rows[index-1].rank : index+1;
  });
  return rows;
}
