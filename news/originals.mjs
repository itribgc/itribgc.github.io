// Stable source links keep the original discussion and member-facing articles intact.
export const originals=new Map([
  ['club20260608original','/example/2026-06-08-site-user-guide/'],
  ['club20260516original','/example/2026-05-16-city_treasure_hunt/'],
  ['club20260408original','/example/2026-04-08-Orientation/'],
  ['club20260401original','/example/2026-04-01-demon_king_challenge/']
]);
export const importedPath=path=>[...originals.values()].includes(path);
