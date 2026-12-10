import type { RoadEdge, RoadNode } from '../../shared/domain.js';

const NODE_DEFS: Array<[string, string, number, number]> = [
  ['n-yelahanka', 'Yelahanka Depot', 13.1007, 77.5963],
  ['n-hebbal', 'Hebbal Camp', 13.0358, 77.597],
  ['n-peenya', 'Peenya Reserve', 13.0285, 77.5197],
  ['n-majestic', 'Majestic Junction', 12.9767, 77.5713],
  ['n-mgroad', 'MG Road Hub', 12.9756, 77.6066],
  ['n-indiranagar', 'Indiranagar Camp', 12.9784, 77.6408],
  ['n-krpuram', 'KR Puram Bridge', 13.0012, 77.6959],
  ['n-whitefield', 'Whitefield Hub', 12.9698, 77.7499],
  ['n-marathahalli', 'Marathahalli ORR', 12.9592, 77.6974],
  ['n-jayanagar', 'Jayanagar Store', 12.925, 77.5938],
  ['n-koramangala', 'Koramangala Stadium', 12.9352, 77.6245],
  ['n-silkboard', 'Silk Board Junction', 12.9177, 77.6238],
  ['n-hsr', 'HSR Sector 2', 12.9121, 77.6446],
  ['n-bellandur', 'Bellandur Hall', 12.926, 77.6762],
  ['n-electronic', 'Electronic City Camp', 12.8452, 77.6602],
];

const EDGE_DEFS: Array<[string, string, string, string, number, number]> = [
  ['e-yel-heb', 'n-yelahanka', 'n-hebbal', 'Bellary Rd North', 7.4, 14],
  ['e-heb-pee', 'n-hebbal', 'n-peenya', 'ORR West', 8.6, 17],
  ['e-heb-mg', 'n-hebbal', 'n-mgroad', 'Mekhri-Cunningham Rd', 7.1, 15],
  ['e-heb-krp', 'n-hebbal', 'n-krpuram', 'ORR North-East', 11.4, 21],
  ['e-pee-maj', 'n-peenya', 'n-majestic', 'Tumkur Rd', 8.2, 18],
  ['e-maj-mg', 'n-majestic', 'n-mgroad', 'Kasturba Rd', 4.1, 10],
  ['e-maj-jay', 'n-majestic', 'n-jayanagar', 'Lalbagh Rd', 6.4, 14],
  ['e-mg-ind', 'n-mgroad', 'n-indiranagar', 'Old Madras Rd', 3.9, 9],
  ['e-mg-kor', 'n-mgroad', 'n-koramangala', 'Richmond-Koramangala Rd', 5.1, 12],
  ['e-ind-krp', 'n-indiranagar', 'n-krpuram', 'Old Madras East', 6.7, 14],
  ['e-ind-mar', 'n-indiranagar', 'n-marathahalli', 'HAL Airport Rd', 6.8, 15],
  ['e-ind-kor', 'n-indiranagar', 'n-koramangala', '100ft Inner Ring', 5.3, 12],
  ['e-krp-whi', 'n-krpuram', 'n-whitefield', 'ITPL Main Rd', 7.2, 16],
  ['e-whi-mar', 'n-whitefield', 'n-marathahalli', 'Varthur-Marathahalli Rd', 6.1, 14],
  ['e-mar-bel', 'n-marathahalli', 'n-bellandur', 'ORR Bellandur Stretch', 4.5, 11],
  ['e-kor-bel', 'n-koramangala', 'n-bellandur', 'Sarjapur-Bellandur Rd', 5.8, 13],
  ['e-kor-jay', 'n-koramangala', 'n-jayanagar', 'Dairy Circle Rd', 3.7, 9],
  ['e-kor-slk', 'n-koramangala', 'n-silkboard', 'Hosur-Koramangala Link', 2.2, 7],
  ['e-jay-slk', 'n-jayanagar', 'n-silkboard', 'BTM Ring Rd', 3.6, 9],
  ['e-slk-hsr', 'n-silkboard', 'n-hsr', 'ORR Silk Board-HSR', 2.5, 7],
  ['e-hsr-bel', 'n-hsr', 'n-bellandur', 'Agara-Bellandur ORR', 3.9, 10],
  ['e-slk-ele', 'n-silkboard', 'n-electronic', 'Hosur Elevated Expy', 9.2, 15],
  ['e-hsr-ele', 'n-hsr', 'n-electronic', 'Kudlu-Electronic City Rd', 8.1, 16],
  ['e-jay-ele', 'n-jayanagar', 'n-electronic', 'Bannerghatta Bypass', 11.8, 22],
];

export function createSeedRoadNodes(): RoadNode[] {
  return NODE_DEFS.map(([id, label, lat, lng]) => ({ id, label, coord: { lat, lng } }));
}

export function createSeedRoadEdges(): RoadEdge[] {
  return EDGE_DEFS.map(([id, from, to, name, distanceKm, travelMinutes]) => ({
    id,
    from,
    to,
    name,
    distanceKm,
    travelMinutes,
    blocked: false,
  }));
}
