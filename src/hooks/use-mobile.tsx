import * as React from "react"

const MOBILE_BREAKPOINT = 768
const QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

const subscribe = (onChange: () => void) => {
    const mql = window.matchMedia(QUERY)
    mql.addEventListener("change", onChange)
    return () => mql.removeEventListener("change", onChange)
}

// Read on every render, the first included, so a phone never mounts the desktop layout first.
const isNarrow = () => window.innerWidth < MOBILE_BREAKPOINT

export function useIsMobile() {
    return React.useSyncExternalStore(subscribe, isNarrow, () => false)
}
