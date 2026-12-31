// Everything on the anniversary page that's meant to be edited by hand.

// The day you got together, as 'YYYY-MM-DD'. When set, the ending also shows a
// live count of days together. Leave null to hide it.
export const TOGETHER_SINCE = '2020-12-25';

export const INTRO = {
  greeting: "Hey, it's",
  names: ['Ben', 'Rachel'],
  line: 'Six years. Six laps around the sun.',
};

export const YEARS = [
  { year: 2021, label: 'Lap one', line: 'One hike, one very good dog, and all of golden hour.' },
  { year: 2022, label: 'Lap two', line: 'A prom poster, a graduation cap, a gingerbread house.' },
  { year: 2023, label: 'Lap three', line: 'Ramen. Then more ramen.' },
  { year: 2024, label: 'Lap four', line: 'Dressed up for dinner. Mouse ears for lunch.' },
  { year: 2025, label: 'Lap five', line: 'Fewer photos. Good ones, though.' },
  { year: 2026, label: 'Lap six', line: 'A plushie, a kitten, a cake, and New York.' },
];

export const FINALE = {
  title: 'Happy 6th Anniversary, Bobabolt',
  line: 'All this time, we were drawing a six.',
};

// In order along the trail. Files live in public/six/ (six-media/ while the page is off): <id>.webp, plus <id>.mp4
// for clips. atlas.webp holds a 256px tile of each, 8 per row, in this order.
export const PHOTOS = [
  { id: '01', year: 2021, date: '2021-02', aspect: 1.3333 },
  { id: '02', year: 2021, date: '2021-02', aspect: 1.3333 },
  { id: '03', year: 2021, date: '2021-02', aspect: 1.3333 },
  { id: '04', year: 2021, date: '2021-02', aspect: 0.75 },
  { id: '05', year: 2021, date: '2021-02', aspect: 1.3333 },
  { id: '06', year: 2021, date: '2021-02', aspect: 1.3333 },
  { id: '07', year: 2021, date: '2021-02', aspect: 0.75 },
  { id: '08', year: 2021, date: '2021-03', aspect: 1.3333 },
  { id: '09', year: 2021, date: '2021-03', aspect: 0.5625, clip: true },
  { id: '10', year: 2021, date: '2021-03', aspect: 0.5625, clip: true },
  { id: '11', year: 2021, date: '2021-08', aspect: 0.75 },
  { id: '12', year: 2021, date: '2021-08', aspect: 1.3333 },
  { id: '13', year: 2021, date: '2021-11', aspect: 0.75 },
  { id: '14', year: 2022, date: '2022-01', aspect: 0.5625, clip: true },
  { id: '15', year: 2022, date: '2022-04', aspect: 0.75 },
  { id: '16', year: 2022, date: null, aspect: 1.0 },
  { id: '17', year: 2022, date: '2022-05', aspect: 1.3333 },
  { id: '18', year: 2022, date: '2022-05', aspect: 0.75 },
  { id: '19', year: 2022, date: '2022-05', aspect: 0.75 },
  { id: '20', year: 2022, date: '2022-07', aspect: 1.3333 },
  { id: '21', year: 2022, date: '2022-11', aspect: 0.75 },
  { id: '22', year: 2022, date: '2022-12', aspect: 0.75 },
  { id: '23', year: 2023, date: '2023-01', aspect: 0.75 },
  { id: '24', year: 2023, date: '2023-02', aspect: 0.75 },
  { id: '25', year: 2023, date: '2023-03', aspect: 0.75 },
  { id: '26', year: 2023, date: '2023-04', aspect: 0.75 },
  { id: '27', year: 2023, date: '2023-04', aspect: 0.75 },
  { id: '28', year: 2023, date: '2023-07', aspect: 0.75 },
  { id: '29', year: 2023, date: '2023-07', aspect: 0.75 },
  { id: '30', year: 2023, date: '2023-08', aspect: 0.75 },
  { id: '31', year: 2023, date: '2023-09', aspect: 0.75 },
  { id: '32', year: 2023, date: '2023-09', aspect: 1.3333 },
  { id: '33', year: 2023, date: '2023-12', aspect: 1.3333 },
  { id: '34', year: 2024, date: '2024-01', aspect: 0.5625, clip: true },
  { id: '35', year: 2024, date: '2024-02', aspect: 0.75 },
  { id: '36', year: 2024, date: '2024-02', aspect: 1.3333 },
  { id: '37', year: 2024, date: '2024-02', aspect: 0.75 },
  { id: '38', year: 2024, date: '2024-03', aspect: 0.75 },
  { id: '39', year: 2024, date: '2024-03', aspect: 1.3333 },
  { id: '40', year: 2024, date: '2024-03', aspect: 1.3333 },
  { id: '41', year: 2024, date: '2024-04', aspect: 0.75 },
  { id: '42', year: 2024, date: '2024-04', aspect: 1.3333 },
  { id: '43', year: 2024, date: '2024-09', aspect: 0.75 },
  { id: '44', year: 2024, date: '2024-12', aspect: 0.75 },
  { id: '45', year: 2024, date: '2024-12', aspect: 1.3333 },
  { id: '46', year: 2025, date: '2025-02', aspect: 0.75 },
  { id: '47', year: 2025, date: '2025-08', aspect: 0.75 },
  { id: '48', year: 2026, date: '2026-03', aspect: 0.75 },
  { id: '49', year: 2026, date: '2026-03', aspect: 1.3333 },
  { id: '50', year: 2026, date: '2026-03', aspect: 0.5625, clip: true },
  { id: '51', year: 2026, date: '2026-03', aspect: 0.75 },
  { id: '52', year: 2026, date: '2026-03', aspect: 0.75 },
  { id: '53', year: 2026, date: '2026-06', aspect: 0.75 },
  { id: '54', year: 2026, date: '2026-06', aspect: 0.75 },
  { id: '55', year: 2026, date: '2026-07', aspect: 0.75 },
  { id: '56', year: 2026, date: '2026-10', aspect: 0.75 },
  { id: '57', year: 2026, date: '2026-11', aspect: 1.3333 },
  { id: '58', year: 2026, date: '2026-11', aspect: 0.75 },
  { id: '59', year: 2026, date: '2026-11', aspect: 0.75 },
  { id: '60', year: 2026, date: '2026-11', aspect: 0.75 },
  { id: '61', year: 2026, date: '2026-11', aspect: 1.3333 },
  { id: '62', year: 2026, date: '2026-11', aspect: 0.75 },
  { id: '63', year: 2026, date: '2026-12', aspect: 0.75 },
];
