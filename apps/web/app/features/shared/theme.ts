/** Light or dark. The choice lives on <html data-theme> and is remembered in this browser. */
export const THEME_KEY = 'citisphere-theme';

/** Runs before the page is drawn, so a saved dark choice does not flash white first. */
export const themeScript = `try{if(localStorage.getItem('${THEME_KEY}')==='dark')document.documentElement.dataset.theme='dark'}catch{}`;
