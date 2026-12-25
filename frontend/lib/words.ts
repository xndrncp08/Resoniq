/** A stored key as words: "power-amp" reads "Power amp". */
export const words = (s: string) => s[0].toUpperCase() + s.slice(1).replace(/-/g, " ");
