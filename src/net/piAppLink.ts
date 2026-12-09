const PI_APP_URL = 'https://ludoraaagp9782.pinet.com/';

export function createPiAppUrl(inviteCode?: string): string {
  const url = new URL(PI_APP_URL);
  if (inviteCode) url.searchParams.set('invite', inviteCode);
  return url.toString();
}
