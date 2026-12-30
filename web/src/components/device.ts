/** A mouse means a PC. The same condition is used in styles.css. */
export const withMouse = matchMedia('(hover: hover) and (pointer: fine)').matches;

/** The phone layout, with one thing at a time on the screen. */
export const isPhone = () => matchMedia('(max-width: 699.98px)').matches;
