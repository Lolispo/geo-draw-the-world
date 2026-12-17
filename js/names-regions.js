// First-level divisions for Name Them All, as plain data for fromList().

export const US_STATES = [
  'Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware',
  'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky',
  'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi',
  'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey', 'New Mexico',
  'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania',
  'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont',
  'Virginia', 'Washington', 'West Virginia', 'Wisconsin', 'Wyoming',
].map((name) => ({ name }));

// [name, characters, the full form's characters, other spellings]. Taiwan is not here: the
// app lists it as its own entry among the countries.
const CN = [
  ['Anhui', '安徽', '安徽省'],
  ['Beijing', '北京', '北京市', 'Peking'],
  ['Chongqing', '重庆', '重庆市', 'Chungking', '重慶'],
  ['Fujian', '福建', '福建省', 'Fukien'],
  ['Gansu', '甘肃', '甘肃省', '甘肅'],
  ['Guangdong', '广东', '广东省', 'Canton', '廣東'],
  ['Guangxi', '广西', '广西壮族自治区', '廣西'],
  ['Guizhou', '贵州', '贵州省', '貴州'],
  ['Hainan', '海南', '海南省'],
  ['Hebei', '河北', '河北省'],
  ['Heilongjiang', '黑龙江', '黑龙江省', '黑龍江'],
  ['Henan', '河南', '河南省'],
  ['Hong Kong', '香港', '香港特别行政区', 'Xianggang'],
  ['Hubei', '湖北', '湖北省'],
  ['Hunan', '湖南', '湖南省'],
  ['Inner Mongolia', '内蒙古', '内蒙古自治区', 'Nei Mongol', 'Neimenggu', '內蒙古'],
  ['Jiangsu', '江苏', '江苏省', '江蘇'],
  ['Jiangxi', '江西', '江西省'],
  ['Jilin', '吉林', '吉林省'],
  ['Liaoning', '辽宁', '辽宁省', '遼寧'],
  ['Macau', '澳门', '澳门特别行政区', 'Macao', 'Aomen', '澳門'],
  ['Ningxia', '宁夏', '宁夏回族自治区', '寧夏'],
  ['Qinghai', '青海', '青海省'],
  ['Shaanxi', '陕西', '陕西省', '陝西'],
  ['Shandong', '山东', '山东省', '山東'],
  ['Shanghai', '上海', '上海市'],
  ['Shanxi', '山西', '山西省'],
  ['Sichuan', '四川', '四川省', 'Szechuan', 'Szechwan'],
  ['Tianjin', '天津', '天津市', 'Tientsin'],
  ['Tibet', '西藏', '西藏自治区', 'Xizang'],
  ['Xinjiang', '新疆', '新疆维吾尔自治区'],
  ['Yunnan', '云南', '云南省', '雲南'],
  ['Zhejiang', '浙江', '浙江省'],
];
export const CN_PROVINCES = CN.map(([name, native, ...aliases]) => ({ name, native, aliases: [native, ...aliases] }));
