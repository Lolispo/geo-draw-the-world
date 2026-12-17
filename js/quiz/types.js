// Every kind of quick question, for the overview at About → Games: what you do, an
// example, what it is made from, and the full game it is a short version of, if any.
export const QUESTION_TYPES = {
  bigger: { label: 'Which of two', how: 'Pick which of two countries has more of something', example: 'Which has more people: Chile or Peru?', data: 'Numbers' },
  'odd-one': { label: 'Most or least of four', how: 'Four countries: pick the one with the most, or the least', example: 'Which of these has the largest land area?', data: 'Numbers' },
  'best-in-group': { label: 'Best in a group', how: 'Pick the highest in a group of countries that belong together', example: 'Of these Nordic countries, which has the most people?', data: 'Numbers' },
  combo: { label: 'Two together', how: 'Add two countries up and say if they beat a third', example: 'Do Kenya and Ghana together have more people than Egypt?', data: 'Numbers' },
  slider: { label: 'Guess the number', how: 'Drag a slider to your guess. The closer you are, the more points', example: 'What is life expectancy in Japan?', data: 'Numbers' },
  first: { label: 'Who was first', how: 'Pick the country that became independent first', example: 'Which became independent first?', data: 'Independence years' },
  order: { label: 'Put in order', how: 'Tap four countries from highest to lowest', example: 'Put these in order by population', data: 'Numbers', from: 'Rank the World' },
  insert: { label: 'Where does it go', how: 'Drag one country into its place in a ranked list of three', example: 'Where does Peru go? Highest GDP at the top', data: 'Numbers', from: 'Rank the World' },
  'top-pick': { label: 'Pick the top 3', how: 'Pick the three highest, or lowest, from a handful of countries', example: 'Pick the top 3 by total exports', data: 'Numbers', from: 'Top 10 / Bottom 10' },
  neighbour: { label: 'Which one borders it', how: 'Four countries near each other: pick the one that shares a border', example: 'Which of these borders Poland?', data: 'Borders' },
  trade: { label: 'Top trade partner', how: 'Pick the country that buys the most from another', example: 'Who buys most of Norway\'s exports?', data: 'Trade' },
  religion: { label: 'Main religion', how: 'Pick the country where most people follow a religion', example: 'In which of these countries are most people Hindu?', data: 'Religion' },
  north: { label: 'Further north', how: 'Pick which of two countries reaches further north', example: 'Whose northernmost point is further north: Spain or Turkey?', data: 'Maps' },
  where: { label: 'Find it on the map', how: 'Four dots on a map: pick the one that is the country', example: 'Where is Ghana?', data: 'Maps' },
  continent: { label: 'Which continent', how: 'Pick the continent a country is in', example: 'Which continent is Suriname in?', data: 'Maps' },
  shape: { label: 'Name the shape', how: 'See an outline, pick the country', example: 'Which country is this?', data: 'Outlines', from: 'Guess the Shape' },
  outline: { label: 'Pick the outline', how: 'See a name, pick its outline from four', example: 'Which of these is Vietnam?', data: 'Outlines' },
  flag: { label: 'Colour not in the flag', how: 'Pick the flag that does not have a colour', example: 'Which of these flags has no red?', data: 'Flags' },
  emblem: { label: 'Whose coat of arms', how: 'See a coat of arms, pick the country', example: 'Whose coat of arms is this?', data: 'Coats of arms' },
  mix: { label: 'Mix the colour', how: 'One colour is missing from a flag: mix it yourself, as close as you can', example: 'Mix the colour missing from Nigeria\'s flag', data: 'Flags', from: 'Flag Color Picker' },
  'flag-missing': { label: 'Missing colour', how: 'One colour is missing from a flag: pick another flag that has it', example: 'Chad\'s flag is missing a colour. Which flag has it?', data: 'Flags', from: 'Flag Color Quiz' },
  'flag-pie': { label: 'Flag as a pie', how: 'A pie chart shows how much of each colour a flag has: pick the flag', example: 'Which flag has these colours, in these amounts?', data: 'Flags', from: 'Flag Pie' },
  native: { label: 'In its own language', how: 'A country\'s name, largest city and a famous person, written in its own language: pick the country', example: 'Which country is this?', data: 'Languages', from: 'In Their Own Words' },
};

// The games with a screen of their own.
export const FULL_GAMES = {
  'Rank the World': { how: 'Place countries one by one on a growing line by their value, with three lives', route: '#/rank' },
  'Top 10 / Bottom 10': { how: 'Find the countries at the top or bottom of a ranking, one at a time, with three lives', route: '#/top10' },
  'Name Them All': { how: 'Type every country or capital on one letter, every US state, or every Chinese province', route: '#/names' },
  'In Their Own Words': { how: 'Pick the country from its name, largest city and a famous person in its own language', route: '#/native' },
  'Draw the World': { how: 'Draw a country from memory, then place it on the map', route: '#/draw' },
  'Guess the Shape': { how: 'Name the country from its outline, or from a few pixels', route: '#/shape' },
  'Flag Color Picker': { how: 'Mix the colour missing from a flag, as close as you can', route: '#/flag-picker' },
  'Flag Color Quiz': { how: 'Pick the colour missing from a flag', route: '#/flags' },
  'Flag Pie': { how: 'Pick the flag from a pie chart of its colours', route: '#/flag-pie' },
  'Flag Ring': { how: 'Watch every flag bounce in a spinning ring until one is left', route: '#/flag-ring' },
};
