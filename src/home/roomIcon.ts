import {
  Archive, Baby, Bath, BedDouble, Car, CookingPot, DoorOpen, Dumbbell, Flower2, Footprints, House, Monitor, Package, ShowerHead, Sofa, Trees, Tv, Utensils,
  WashingMachine, Waves, type LucideIcon,
} from 'lucide-react';

/** A picture for a room, by the words in its name. The order matters: "Bathroom" is not "Bedroom". */
const ROOMS: [RegExp, LucideIcon][] = [
  [/kid|child|nursery|baby|kinder|enfant|playroom/i, Baby],
  [/en ?suite|shower|powder|toilet|\bwc\b/i, ShowerHead],
  [/bath|\bbad\b|bain|baño/i, Bath],
  [/bed ?room|master|guest|schlaf|chambre|dormitorio/i, BedDouble],
  [/kitchen|pantry|küche|cuisine|cocina/i, CookingPot],
  [/dining|esszimmer|comedor/i, Utensils],
  [/theat|media|cinema|\btv\b|movie/i, Tv],
  [/living|lounge|family|sitting|wohn|salon|salón/i, Sofa],
  [/office|study|desk|büro|bureau|despacho/i, Monitor],
  [/laundry|utility|wasch|buanderie|lavadero/i, WashingMachine],
  [/garage|car ?port|driveway/i, Car],
  [/pool|spa\b/i, Waves],
  [/front (garden|yard)|flower|vorgarten/i, Flower2],
  [/garden|yard|outdoor|outside|patio|deck|terrace|balcony|garten|jardin/i, Trees],
  [/gym|fitness/i, Dumbbell],
  [/entry|entrance|foyer|porch|hall|corridor|landing|stairs|flur/i, Footprints],
  [/attic|loft|dachboden|grenier/i, Archive],
  [/storage|store ?room|shed|closet|wardrobe|robe|keller|basement|cellar/i, Package],
  [/door|gate/i, DoorOpen],
];

export const roomIcon = (name: string): LucideIcon => ROOMS.find(([re]) => re.test(name))?.[1] ?? House;
