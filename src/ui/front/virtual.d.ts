/**
 * Build-time modules made by the Vite plugin in vite.config.ts (UI-06). Each is its own lazy
 * chunk: the front-matter text, CREDITS.md, the loading facts and the licence texts.
 */
declare module 'virtual:arc-front' {
  const data: import('./front-types').FrontMatter;
  export default data;
}

declare module 'virtual:arc-credits' {
  const data: import('./front-types').CreditsData;
  export default data;
}

declare module 'virtual:arc-facts' {
  const data: import('./front-types').Fact[];
  export default data;
}

declare module 'virtual:arc-licenses' {
  const data: import('./front-types').LicenseEntry[];
  export default data;
}
