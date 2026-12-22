import { useLayoutEffect } from 'react';

/** The browser keeps the page's scroll position when only the step changes; start each new `step` from the top. */
export const useScrollToTop = (step: string) => {
    // Layout effect: runs before paint, so the new step never flashes at the old position.
    useLayoutEffect(() => {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }, [step]);
};
