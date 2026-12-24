import type { MouseEvent } from 'react';

// Going to another website, for example to the bank. The demonstration shows the bank in a frame instead:
// its server lives in the page, and leaving the page would switch it off.

let otherWay: ((address: string) => void) | null = null;

export function goTo(address: string): void {
  if (otherWay === null) window.location.assign(address);
  else otherWay(address);
}

/** For a link: the browser follows it by itself, unless there is another way. */
export function onLinkOut(event: MouseEvent<HTMLAnchorElement>): void {
  if (otherWay === null) return;
  event.preventDefault();
  otherWay(event.currentTarget.href);
}

/** Returns what takes the change back. */
export function changeWayOut(way: (address: string) => void): () => void {
  otherWay = way;
  return () => {
    otherWay = null;
  };
}
