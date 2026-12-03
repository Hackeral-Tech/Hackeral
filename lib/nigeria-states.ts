/* Nigeria's 36 states and the FCT, grouped the way people actually say them.
 *
 * The map uses these as a grid rather than as geography: a state is lit when it has an
 * open call, so the picture answers "where can I go?" without pretending we have a pin in
 * every local government area. */

export type Zone = "North West" | "North East" | "North Central" | "South West" | "South East" | "South South";

export type StateEntry = { name: string; zone: Zone };

export const NIGERIAN_STATES: StateEntry[] = [
  { name: "Sokoto", zone: "North West" },
  { name: "Kebbi", zone: "North West" },
  { name: "Zamfara", zone: "North West" },
  { name: "Katsina", zone: "North West" },
  { name: "Kano", zone: "North West" },
  { name: "Jigawa", zone: "North West" },
  { name: "Kaduna", zone: "North West" },

  { name: "Borno", zone: "North East" },
  { name: "Yobe", zone: "North East" },
  { name: "Adamawa", zone: "North East" },
  { name: "Bauchi", zone: "North East" },
  { name: "Gombe", zone: "North East" },
  { name: "Taraba", zone: "North East" },

  { name: "Niger", zone: "North Central" },
  { name: "Kwara", zone: "North Central" },
  { name: "Kogi", zone: "North Central" },
  { name: "Benue", zone: "North Central" },
  { name: "Nasarawa", zone: "North Central" },
  { name: "Plateau", zone: "North Central" },
  { name: "FCT", zone: "North Central" },

  { name: "Lagos", zone: "South West" },
  { name: "Ogun", zone: "South West" },
  { name: "Oyo", zone: "South West" },
  { name: "Osun", zone: "South West" },
  { name: "Ondo", zone: "South West" },
  { name: "Ekiti", zone: "South West" },

  { name: "Anambra", zone: "South East" },
  { name: "Enugu", zone: "South East" },
  { name: "Ebonyi", zone: "South East" },
  { name: "Abia", zone: "South East" },
  { name: "Imo", zone: "South East" },

  { name: "Delta", zone: "South South" },
  { name: "Edo", zone: "South South" },
  { name: "Bayelsa", zone: "South South" },
  { name: "Rivers", zone: "South South" },
  { name: "Akwa Ibom", zone: "South South" },
  { name: "Cross River", zone: "South South" },
];

export const ZONES: Zone[] = [
  "North West",
  "North East",
  "North Central",
  "South West",
  "South East",
  "South South",
];

/** Cities we publish under, and the state they belong to. Used when a listing names the
 *  city but the state is missing or written differently. */
const CITY_TO_STATE: Record<string, string> = {
  lagos: "Lagos",
  ikeja: "Lagos",
  yaba: "Lagos",
  lekki: "Lagos",
  abuja: "FCT",
  kano: "Kano",
  kaduna: "Kaduna",
  "port harcourt": "Rivers",
  ibadan: "Oyo",
  enugu: "Enugu",
  "benin city": "Edo",
  jos: "Plateau",
  abeokuta: "Ogun",
  akure: "Ondo",
  osogbo: "Osun",
  ilorin: "Kwara",
  minna: "Niger",
  makurdi: "Benue",
  lafia: "Nasarawa",
  bauchi: "Bauchi",
  gombe: "Gombe",
  maiduguri: "Borno",
  yola: "Adamawa",
  jalingo: "Taraba",
  damaturu: "Yobe",
  sokoto: "Sokoto",
  katsina: "Katsina",
  dutse: "Jigawa",
  "birnin kebbi": "Kebbi",
  gusau: "Zamfara",
  awka: "Anambra",
  umuahia: "Abia",
  owerri: "Imo",
  abakaliki: "Ebonyi",
  yenagoa: "Bayelsa",
  "uyo": "Akwa Ibom",
  calabar: "Cross River",
  asaba: "Delta",
  warri: "Delta",
  lokoja: "Kogi",
};

const CANONICAL = new Map(NIGERIAN_STATES.map((state) => [state.name.toLowerCase(), state.name]));

/** Whatever the listing called the place, return one of our state names or null. */
export function stateFor(city: string | null | undefined, state: string | null | undefined): string | null {
  const explicit = (state ?? "").trim().toLowerCase();
  if (explicit) {
    if (CANONICAL.has(explicit)) return CANONICAL.get(explicit)!;
    if (explicit === "fct" || explicit === "abuja" || explicit === "federal capital territory") return "FCT";
  }

  const fromCity = CITY_TO_STATE[(city ?? "").trim().toLowerCase()];
  return fromCity ?? null;
}
