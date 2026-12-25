export type Season = "christmas";

// Seasonal decoration is on in local development only. A production build shows it
// when NEXT_PUBLIC_VHOUSE_SEASON=christmas is set; "off" hides it everywhere.
const setting = process.env.NEXT_PUBLIC_VHOUSE_SEASON || (process.env.NODE_ENV === "development" ? "christmas" : "off");

export const season: Season | undefined = setting === "christmas" ? "christmas" : undefined;
