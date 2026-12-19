/** Shared controls for the in-game auction layout. */
export const FRAME = "rounded-xl border border-slate-200";
const BUTTON_BASE =
    "inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl border px-3 focus-visible:outline-2 focus-visible:outline-teal-700 disabled:pointer-events-none disabled:opacity-40";
export const BUTTON = `${BUTTON_BASE} border-slate-300 bg-white hover:bg-slate-100 hover:text-slate-900`;
export const SEARCH_BUTTON = `${BUTTON_BASE} border-teal-700 bg-teal-700 font-bold text-white hover:bg-teal-800`;
export const FIELD = "h-10 rounded-xl border border-slate-300 bg-white px-3";
/** Category, listings and (from 1280px) detail columns; the search row reuses them. */
export const COLUMNS =
    "md:grid-cols-[11.75rem_minmax(0,1fr)] xl:grid-cols-[clamp(10rem,13vw,17rem)_minmax(0,1fr)_clamp(19rem,24vw,36rem)]";
