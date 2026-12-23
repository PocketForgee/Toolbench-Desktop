/** What scrolls: the page area of the Windows window (src/shell/desktop.tsx), or the whole page on the phone. */
export const pageBox = () => document.querySelector<HTMLElement>(".dk-page");
export const pageScroller = (): HTMLElement | Window => pageBox() ?? window;
