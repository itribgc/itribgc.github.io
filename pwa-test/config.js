// Public means signed-in, non-anonymous members.
export const PWA_PUBLIC_ENABLED = false;
export function eligible(user, token, policy) {
  if (!user || user.isAnonymous || user.uid !== token?.claims?.sub) return false;
  const claims = token.claims;
  if (claims.aud !== policy.PROJECT_ID || claims.iss !== 'https://securetoken.google.com/' + policy.PROJECT_ID || !(claims.exp * 1000 > Date.now())) return false;
  return PWA_PUBLIC_ENABLED || (policy.isAllowed(user, token) && claims.email?.toLowerCase() === 'itribgc@gmail.com');
}
