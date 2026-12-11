export interface ChinaCity {
  cityZh: string;
  cityEn: string;
  provinceZh: string;
  aliases: string[];
  showstartCode?: string;
  /** GCJ-02 longitude */
  lng: number;
  /** GCJ-02 latitude */
  lat: number;
  featured?: boolean;
}

export const CHINA_CITIES: ChinaCity[] = [
  { cityZh: '北京', cityEn: 'Beijing', provinceZh: '北京', aliases: ['beijing', 'bj', 'peking'], showstartCode: '10', lng: 116.407526, lat: 39.90403, featured: true },
  { cityZh: '上海', cityEn: 'Shanghai', provinceZh: '上海', aliases: ['shanghai', 'sh'], showstartCode: '21', lng: 121.473701, lat: 31.230416, featured: true },
  { cityZh: '成都', cityEn: 'Chengdu', provinceZh: '四川', aliases: ['chengdu', 'cd'], showstartCode: '28', lng: 104.066541, lat: 30.572269, featured: true },
  { cityZh: '广州', cityEn: 'Guangzhou', provinceZh: '广东', aliases: ['guangzhou', 'gz', 'canton'], showstartCode: '20', lng: 113.264385, lat: 23.129112, featured: true },
  { cityZh: '深圳', cityEn: 'Shenzhen', provinceZh: '广东', aliases: ['shenzhen', 'sz'], showstartCode: '755', lng: 114.057868, lat: 22.543099, featured: true },
  { cityZh: '杭州', cityEn: 'Hangzhou', provinceZh: '浙江', aliases: ['hangzhou', 'hz'], showstartCode: '571', lng: 120.15507, lat: 30.274084, featured: true },
  { cityZh: '重庆', cityEn: 'Chongqing', provinceZh: '重庆', aliases: ['chongqing', 'cq'], showstartCode: '23', lng: 106.551556, lat: 29.563009, featured: true },
  { cityZh: '武汉', cityEn: 'Wuhan', provinceZh: '湖北', aliases: ['wuhan', 'wh'], showstartCode: '27', lng: 114.305393, lat: 30.593099, featured: true },
  { cityZh: '长沙', cityEn: 'Changsha', provinceZh: '湖南', aliases: ['changsha', 'cs'], showstartCode: '731', lng: 112.938814, lat: 28.228209, featured: true },
  { cityZh: '西安', cityEn: "Xi'an", provinceZh: '陕西', aliases: ['xian', "xi'an", 'xa'], showstartCode: '29', lng: 108.93977, lat: 34.341574, featured: true },
  { cityZh: '南京', cityEn: 'Nanjing', provinceZh: '江苏', aliases: ['nanjing', 'nj'], showstartCode: '25', lng: 118.796877, lat: 32.060255 },
  { cityZh: '苏州', cityEn: 'Suzhou', provinceZh: '江苏', aliases: ['suzhou'], showstartCode: '512', lng: 120.585315, lat: 31.298886 },
  { cityZh: '天津', cityEn: 'Tianjin', provinceZh: '天津', aliases: ['tianjin', 'tj'], showstartCode: '22', lng: 117.200983, lat: 39.084158 },
  { cityZh: '郑州', cityEn: 'Zhengzhou', provinceZh: '河南', aliases: ['zhengzhou', 'zz'], showstartCode: '371', lng: 113.625368, lat: 34.746599 },
  { cityZh: '厦门', cityEn: 'Xiamen', provinceZh: '福建', aliases: ['xiamen', 'xm'], showstartCode: '592', lng: 118.089425, lat: 24.479833 },
  { cityZh: '昆明', cityEn: 'Kunming', provinceZh: '云南', aliases: ['kunming', 'km'], showstartCode: '871', lng: 102.832891, lat: 24.880095 },
  { cityZh: '沈阳', cityEn: 'Shenyang', provinceZh: '辽宁', aliases: ['shenyang', 'sy'], showstartCode: '24', lng: 123.431474, lat: 41.805698 },
  { cityZh: '太原', cityEn: 'Taiyuan', provinceZh: '山西', aliases: ['taiyuan', 'ty'], showstartCode: '351', lng: 112.548879, lat: 37.87059 },
  { cityZh: '青岛', cityEn: 'Qingdao', provinceZh: '山东', aliases: ['qingdao', 'qd'], showstartCode: '532', lng: 120.38264, lat: 36.067082 },
  { cityZh: '济南', cityEn: 'Jinan', provinceZh: '山东', aliases: ['jinan', 'jn'], showstartCode: '531', lng: 117.120098, lat: 36.6512 },
  { cityZh: '合肥', cityEn: 'Hefei', provinceZh: '安徽', aliases: ['hefei', 'hf'], showstartCode: '551', lng: 117.227239, lat: 31.820586 },
  { cityZh: '福州', cityEn: 'Fuzhou', provinceZh: '福建', aliases: ['fuzhou', 'fz'], showstartCode: '591', lng: 119.296494, lat: 26.074507 },
  { cityZh: '宁波', cityEn: 'Ningbo', provinceZh: '浙江', aliases: ['ningbo', 'nb'], showstartCode: '574', lng: 121.54402, lat: 29.868336 },
  { cityZh: '大连', cityEn: 'Dalian', provinceZh: '辽宁', aliases: ['dalian', 'dl'], showstartCode: '411', lng: 121.614682, lat: 38.914003 },
  { cityZh: '长春', cityEn: 'Changchun', provinceZh: '吉林', aliases: ['changchun', 'cc'], showstartCode: '431', lng: 125.323544, lat: 43.817071 },
  { cityZh: '哈尔滨', cityEn: 'Harbin', provinceZh: '黑龙江', aliases: ['harbin', 'haerbin', 'hrb'], showstartCode: '451', lng: 126.534967, lat: 45.803775 },
  { cityZh: '南昌', cityEn: 'Nanchang', provinceZh: '江西', aliases: ['nanchang', 'nc'], showstartCode: '791', lng: 115.858198, lat: 28.682892 },
  { cityZh: '贵阳', cityEn: 'Guiyang', provinceZh: '贵州', aliases: ['guiyang', 'gy'], showstartCode: '851', lng: 106.630153, lat: 26.647661 },
  { cityZh: '南宁', cityEn: 'Nanning', provinceZh: '广西', aliases: ['nanning', 'nn'], showstartCode: '771', lng: 108.366543, lat: 22.817002 },
  { cityZh: '石家庄', cityEn: 'Shijiazhuang', provinceZh: '河北', aliases: ['shijiazhuang', 'sjz'], showstartCode: '311', lng: 114.51486, lat: 38.042307 },
  { cityZh: '无锡', cityEn: 'Wuxi', provinceZh: '江苏', aliases: ['wuxi', 'wx'], showstartCode: '510', lng: 120.31191, lat: 31.491169 },
  { cityZh: '常州', cityEn: 'Changzhou', provinceZh: '江苏', aliases: ['changzhou', 'cz'], showstartCode: '519', lng: 119.974061, lat: 31.811226 },
  { cityZh: '温州', cityEn: 'Wenzhou', provinceZh: '浙江', aliases: ['wenzhou', 'wz'], showstartCode: '577', lng: 120.699361, lat: 27.994267 },
  { cityZh: '珠海', cityEn: 'Zhuhai', provinceZh: '广东', aliases: ['zhuhai', 'zh'], showstartCode: '756', lng: 113.576726, lat: 22.270715 },
  { cityZh: '佛山', cityEn: 'Foshan', provinceZh: '广东', aliases: ['foshan', 'fs'], showstartCode: '757', lng: 113.121416, lat: 23.021548 },
  { cityZh: '东莞', cityEn: 'Dongguan', provinceZh: '广东', aliases: ['dongguan', 'dg'], showstartCode: '769', lng: 113.751765, lat: 23.020536 },
  { cityZh: '海口', cityEn: 'Haikou', provinceZh: '海南', aliases: ['haikou', 'hk'], showstartCode: '898', lng: 110.198293, lat: 20.044002 },
  { cityZh: '三亚', cityEn: 'Sanya', provinceZh: '海南', aliases: ['sanya'], showstartCode: '899', lng: 109.511909, lat: 18.252847 },
  { cityZh: '兰州', cityEn: 'Lanzhou', provinceZh: '甘肃', aliases: ['lanzhou', 'lz'], showstartCode: '931', lng: 103.834303, lat: 36.061089 },
  { cityZh: '乌鲁木齐', cityEn: 'Urumqi', provinceZh: '新疆', aliases: ['urumqi', 'wulumuqi', 'xj'], showstartCode: '991', lng: 87.616848, lat: 43.825592 },
  { cityZh: '呼和浩特', cityEn: 'Hohhot', provinceZh: '内蒙古', aliases: ['hohhot', 'huhehaote'], showstartCode: '471', lng: 111.74918, lat: 40.842585 },
  { cityZh: '银川', cityEn: 'Yinchuan', provinceZh: '宁夏', aliases: ['yinchuan'], showstartCode: '951', lng: 106.230909, lat: 38.487193 },
  { cityZh: '泉州', cityEn: 'Quanzhou', provinceZh: '福建', aliases: ['quanzhou'], showstartCode: '595', lng: 118.675675, lat: 24.874132 },
  { cityZh: '烟台', cityEn: 'Yantai', provinceZh: '山东', aliases: ['yantai'], showstartCode: '535', lng: 121.447935, lat: 37.463822 },
  { cityZh: '南通', cityEn: 'Nantong', provinceZh: '江苏', aliases: ['nantong'], showstartCode: '513', lng: 120.894291, lat: 31.980171 },
  { cityZh: '拉萨', cityEn: 'Lhasa', provinceZh: '西藏', aliases: ['lhasa', 'lasa'], showstartCode: '891', lng: 91.117212, lat: 29.646923 },
  { cityZh: '香港', cityEn: 'Hong Kong', provinceZh: '香港', aliases: ['hong kong', 'hongkong'], showstartCode: '852', lng: 114.169361, lat: 22.319304 },
  { cityZh: '澳门', cityEn: 'Macau', provinceZh: '澳门', aliases: ['macau', 'macao'], showstartCode: '853', lng: 113.543028, lat: 22.186835 },
  { cityZh: '台北', cityEn: 'Taipei', provinceZh: '台湾', aliases: ['taipei', 'taibei'], showstartCode: '886', lng: 121.565418, lat: 25.032969 },
];

export const FEATURED_CITIES = CHINA_CITIES.filter((c) => c.featured);

function stripCitySuffix(raw: string): string {
  return raw
    .trim()
    .replace(/特别行政区$/, '')
    .replace(/市$/, '')
    .trim();
}

const CITY_LOOKUP = new Map<string, ChinaCity>();

for (const city of CHINA_CITIES) {
  CITY_LOOKUP.set(city.cityZh.toLowerCase(), city);
  CITY_LOOKUP.set(city.cityEn.toLowerCase(), city);
  CITY_LOOKUP.set(city.cityEn.toLowerCase().replace(/[^a-z0-9]/g, ''), city);
  for (const alias of city.aliases) {
    CITY_LOOKUP.set(alias.toLowerCase(), city);
    CITY_LOOKUP.set(alias.toLowerCase().replace(/[^a-z0-9]/g, ''), city);
  }
}

export function resolveChinaCity(input: string | null | undefined): ChinaCity | null {
  if (!input) return null;
  const cleaned = stripCitySuffix(input);
  if (!cleaned) return null;

  const lower = cleaned.toLowerCase();
  const direct = CITY_LOOKUP.get(lower);
  if (direct) return direct;

  const alnum = lower.replace(/[^a-z0-9]/g, '');
  if (alnum) {
    const byAlnum = CITY_LOOKUP.get(alnum);
    if (byAlnum) return byAlnum;
  }

  for (const city of CHINA_CITIES) {
    if (cleaned.includes(city.cityZh) || lower.includes(city.cityEn.toLowerCase())) {
      return city;
    }
  }

  return null;
}

export function getCityDisplayName(cityZh: string, lang: 'zh' | 'en'): string {
  const found = resolveChinaCity(cityZh);
  if (!found) return cityZh;
  return lang === 'en' ? found.cityEn : found.cityZh;
}

/** URL segment for a city page: the English name for known cities, else the Chinese name. */
export function citySlug(cityZh: string): string {
  const found = resolveChinaCity(cityZh);
  return found ? found.cityEn.toLowerCase().replace(/[^a-z0-9]/g, '') : encodeURIComponent(cityZh);
}

/** The Chinese city name a city-page URL segment refers to. */
export function cityZhFromSlug(slug: string): string | null {
  let decoded = slug;
  try {
    decoded = decodeURIComponent(slug);
  } catch {
    return null;
  }
  return resolveChinaCity(decoded)?.cityZh ?? (decoded.trim() || null);
}
