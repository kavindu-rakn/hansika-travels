import type { RoadNetwork } from '../../domain/journey/road-graph';

/**
 * A coarse sketch of the island's main road corridors, used only to draw the rough shape of a trip
 * so that lines never cross the sea (docs/DESIGN.md, "Routes"). Each corridor has a rough pace
 * (expressway, main road or winding hill road; ADR-0025), so a trip follows the roads a driver
 * would pick rather than the fewest kilometres. It is not navigation data:
 * real routes change with traffic, weather and detours. Nodes are towns and junctions; the places
 * offered to visitors (places.config.ts) and `airport` name a node here, which places their pin.
 *
 * tests/unit/ui/island-map.test.ts checks that every corridor, and the smoothed route between
 * every pair of stops, stays inside the island outline.
 */
export const ROAD_NETWORK: RoadNetwork = {
  nodes: {
    airport: { lat: 7.181, lon: 79.884 },
    colombo: { lat: 6.927, lon: 79.861 },
    kalutara: { lat: 6.59, lon: 79.998 },
    hikkaduwa: { lat: 6.15, lon: 80.14 },
    galle: { lat: 6.033, lon: 80.217 },
    galleEast: { lat: 6.035, lon: 80.33 },
    mirissa: { lat: 5.948, lon: 80.456 },
    matara: { lat: 5.985, lon: 80.54 },
    hambantotaWest: { lat: 6.07, lon: 80.8 },
    hambantota: { lat: 6.15, lon: 81.1 },
    tissamaharama: { lat: 6.284, lon: 81.287 },
    yala: { lat: 6.37, lon: 81.45 },
    wellawaya: { lat: 6.737, lon: 81.103 },
    ella: { lat: 6.867, lon: 81.047 },
    monaragala: { lat: 6.873, lon: 81.351 },
    arugam: { lat: 6.84, lon: 81.836 },
    eastCoast: { lat: 7.3, lon: 81.7 },
    batticaloa: { lat: 7.7, lon: 81.64 },
    polonnaruwa: { lat: 7.94, lon: 81.019 },
    habarana: { lat: 8.036, lon: 80.749 },
    sigiriya: { lat: 7.957, lon: 80.76 },
    dambulla: { lat: 7.86, lon: 80.651 },
    trincomalee: { lat: 8.587, lon: 81.215 },
    anuradhapura: { lat: 8.312, lon: 80.413 },
    vavuniya: { lat: 8.751, lon: 80.497 },
    kilinochchi: { lat: 9.38, lon: 80.4 },
    elephantPass: { lat: 9.5, lon: 80.33 },
    jaffna: { lat: 9.661, lon: 80.026 },
    kurunegala: { lat: 7.487, lon: 80.365 },
    matale: { lat: 7.467, lon: 80.623 },
    kandy: { lat: 7.291, lon: 80.634 },
    kegalle: { lat: 7.253, lon: 80.346 },
    nuwara: { lat: 6.95, lon: 80.789 },
    // Towns on the A4 and A7, from their Wikipedia coordinates (checked 2026-11-30).
    avissawella: { lat: 6.953, lon: 80.218 },
    ratnapura: { lat: 6.681, lon: 80.402 },
    balangoda: { lat: 6.65, lon: 80.683 },
    beragala: { lat: 6.764, lon: 80.915 },
    bandarawela: { lat: 6.833, lon: 80.983 },
    hatton: { lat: 6.89, lon: 80.598 },
  },
  edges: [
    // Colombo–Katunayake Expressway (E03).
    ['airport', 'colombo', 'expressway'],
    ['airport', 'kurunegala'],
    ['colombo', 'kegalle'],
    ['kegalle', 'kandy'],
    // The Southern Expressway (E01) runs inland of these coast corridors, Colombo to Galle.
    ['colombo', 'kalutara', 'expressway'],
    ['kalutara', 'hikkaduwa', 'expressway'],
    ['hikkaduwa', 'galle', 'expressway'],
    ['galle', 'galleEast'],
    ['galleEast', 'mirissa'],
    ['mirissa', 'matara'],
    // …and on from Matara to Hambantota.
    ['matara', 'hambantotaWest', 'expressway'],
    ['hambantotaWest', 'hambantota', 'expressway'],
    ['hambantota', 'tissamaharama'],
    ['tissamaharama', 'yala'],
    ['tissamaharama', 'wellawaya'],
    // Up the Ella Gap: winding.
    ['wellawaya', 'ella', 'hill'],
    ['wellawaya', 'monaragala'],
    ['monaragala', 'arugam'],
    ['arugam', 'eastCoast'],
    ['eastCoast', 'batticaloa'],
    ['batticaloa', 'polonnaruwa'],
    ['polonnaruwa', 'habarana'],
    ['habarana', 'sigiriya'],
    ['sigiriya', 'dambulla'],
    ['habarana', 'dambulla'],
    ['habarana', 'trincomalee'],
    ['anuradhapura', 'trincomalee'],
    ['dambulla', 'anuradhapura'],
    ['anuradhapura', 'vavuniya'],
    ['dambulla', 'vavuniya'],
    ['vavuniya', 'kilinochchi'],
    ['kilinochchi', 'elephantPass'],
    ['elephantPass', 'jaffna'],
    ['kurunegala', 'dambulla'],
    ['kurunegala', 'kandy'],
    ['dambulla', 'matale'],
    ['matale', 'kandy'],
    // Hill country roads: beautiful and slow.
    ['kandy', 'nuwara', 'hill'],
    ['nuwara', 'ella', 'hill'],
    ['kurunegala', 'anuradhapura'],
    // The A4 from Colombo through Avissawella, Ratnapura and Balangoda, climbing to Beragala and
    // dropping through Koslanda to Wellawaya: the usual way down from the hills to Colombo, so a
    // trip ending in Colombo need not drive back through Kandy.
    ['colombo', 'avissawella'],
    ['avissawella', 'ratnapura'],
    ['ratnapura', 'balangoda'],
    ['balangoda', 'beragala', 'hill'],
    ['beragala', 'wellawaya', 'hill'],
    // The A16 from Beragala past Haputale to Bandarawela, then on to Ella.
    ['beragala', 'bandarawela', 'hill'],
    ['bandarawela', 'ella', 'hill'],
    // The A7 from Avissawella through Kitulgala and Hatton up to Nuwara Eliya.
    ['avissawella', 'hatton', 'hill'],
    ['hatton', 'nuwara', 'hill'],
  ],
};
