export interface GamePoint {
  x: number;
  y: number;
}

export function gamePointFromClient(clientX: number, clientY: number): GamePoint {
  if (document.documentElement.classList.contains('game-landscape-fallback')) {
    return { x: clientY, y: window.innerWidth - clientX };
  }
  return { x: clientX, y: clientY };
}

export function localGamePoint(element: Element, clientX: number, clientY: number): GamePoint {
  const rect = element.getBoundingClientRect();
  if (document.documentElement.classList.contains('game-landscape-fallback')) {
    return {
      x: clientY - rect.top,
      y: rect.right - clientX,
    };
  }
  return {
    x: clientX - rect.left,
    y: clientY - rect.top,
  };
}
