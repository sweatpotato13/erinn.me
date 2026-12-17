import { useEffect, useState } from "react";

/** From this width the item detail docks beside the list. */
const WIDE_QUERY = "(min-width: 1280px)";
const MIN_ROWS = 10;
const ROW_HEIGHT = 54;
/** Everything around the rows: site header, search, list header, bottom bar. */
const CHROME_HEIGHT = 400;

/** Whether the detail is docked, and how many listings a page shows. */
export function useAuctionScreen() {
    const [screen, setScreen] = useState({ wide: false, pageSize: MIN_ROWS });
    useEffect(() => {
        const update = () => {
            const wide = window.matchMedia(WIDE_QUERY).matches;
            const rows = Math.floor(
                (window.innerHeight - CHROME_HEIGHT) / ROW_HEIGHT
            );
            setScreen({
                wide,
                pageSize: wide ? Math.max(MIN_ROWS, rows) : MIN_ROWS,
            });
        };
        update();
        window.addEventListener("resize", update);
        return () => window.removeEventListener("resize", update);
    }, []);
    return screen;
}
