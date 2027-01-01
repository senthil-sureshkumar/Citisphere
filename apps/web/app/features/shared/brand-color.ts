/** Organisations created before the Graphite & Indigo palette default to this green in the database. */
const LEGACY_DEFAULT = '#568e68';
export const PRODUCT_PRIMARY = 'light-dark(#c2410c, #3a3c42)';

/**
 * The accent colour to draw for an organisation. A company that picked its own colour keeps it; one still on the old
 * database default is shown in the product palette, so every workspace opens in the same theme.
 */
export const tenantColor = (color?: string | null) =>
  !color || color.toLowerCase() === LEGACY_DEFAULT ? PRODUCT_PRIMARY : color;
