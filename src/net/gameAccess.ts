export function isMobileGameUserAgent(userAgent: string, maxTouchPoints = 0): boolean {
  return /Pi\s?Browser|Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(userAgent)
    || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);
}

export function isMobileGameDevice(): boolean {
  return typeof navigator !== 'undefined'
    && isMobileGameUserAgent(navigator.userAgent, navigator.maxTouchPoints);
}
