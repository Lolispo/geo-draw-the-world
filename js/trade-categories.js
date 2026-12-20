// The product categories the trade charts show: OEC's HS sections folded into a short
// list with plain names. Shared by the build and the app, so the file and the charts
// can never disagree about which section belongs where.
export const TRADE_CATEGORIES = [
  { id: 'machines', name: 'Machines & electronics', color: '#4dabf7', sections: ['Machines'] },
  { id: 'fuel', name: 'Oil, gas & ores', color: '#fd7e14', sections: ['Mineral Products'] },
  { id: 'chemicals', name: 'Chemicals & medicine', color: '#69db7c', sections: ['Chemical Products'] },
  { id: 'vehicles', name: 'Vehicles', color: '#22b8cf', sections: ['Transportation'] },
  { id: 'metals', name: 'Metals', color: '#9775fa', sections: ['Metals'] },
  { id: 'gold', name: 'Gold & gems', color: '#ffd43b', sections: ['Precious Metals'] },
  { id: 'food', name: 'Crops & food', color: '#a9e34b', sections: ['Vegetable Products', 'Foodstuffs', 'Animal and Vegetable Bi-Products'] },
  { id: 'animal', name: 'Fish & meat', color: '#ff8787', sections: ['Animal Products'] },
  { id: 'clothes', name: 'Clothes & shoes', color: '#e599f7', sections: ['Textiles', 'Footwear and Headwear', 'Animal Hides'] },
  { id: 'plastics', name: 'Plastics & rubber', color: '#c9935a', sections: ['Plastics and Rubbers'] },
  { id: 'other', name: 'Everything else', color: '#868e96', sections: ['Instruments', 'Paper Goods', 'Stone And Glass', 'Wood Products', 'Miscellaneous', 'Weapons', 'Arts and Antiques'] },
];

const BY_SECTION = new Map(TRADE_CATEGORIES.flatMap((c, i) => c.sections.map((s) => [s, i])));

// An unknown section lands in "Everything else" rather than vanishing from the total.
export function categoryIndex(section) {
  return BY_SECTION.get(section) ?? TRADE_CATEGORIES.length - 1;
}
