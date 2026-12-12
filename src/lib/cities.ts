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
  // Smaller cities that appear in Showstart's national hip-hop listings.
  { cityZh: '临沂', cityEn: 'Linyi', provinceZh: '山东', aliases: ['linyi'], lng: 118.356448, lat: 35.103493 },
  { cityZh: '洛阳', cityEn: 'Luoyang', provinceZh: '河南', aliases: ['luoyang'], lng: 112.453926, lat: 34.619683 },
  { cityZh: '徐州', cityEn: 'Xuzhou', provinceZh: '江苏', aliases: ['xuzhou'], lng: 117.284124, lat: 34.205768 },
  { cityZh: '绍兴', cityEn: 'Shaoxing', provinceZh: '浙江', aliases: ['shaoxing'], lng: 120.580232, lat: 30.029752 },
  { cityZh: '潍坊', cityEn: 'Weifang', provinceZh: '山东', aliases: ['weifang'], lng: 119.161756, lat: 36.706774 },
  { cityZh: '西宁', cityEn: 'Xining', provinceZh: '青海', aliases: ['xining'], lng: 101.778228, lat: 36.617144 },
  { cityZh: '唐山', cityEn: 'Tangshan', provinceZh: '河北', aliases: ['tangshan'], lng: 118.180193, lat: 39.630867 },
  { cityZh: '包头', cityEn: 'Baotou', provinceZh: '内蒙古', aliases: ['baotou'], lng: 109.840347, lat: 40.657449 },
  { cityZh: '柳州', cityEn: 'Liuzhou', provinceZh: '广西', aliases: ['liuzhou'], lng: 109.415953, lat: 24.325502 },
  { cityZh: '桂林', cityEn: 'Guilin', provinceZh: '广西', aliases: ['guilin'], lng: 110.290194, lat: 25.273566 },
  { cityZh: '赣州', cityEn: 'Ganzhou', provinceZh: '江西', aliases: ['ganzhou'], lng: 114.935029, lat: 25.831829 },
  { cityZh: '遵义', cityEn: 'Zunyi', provinceZh: '贵州', aliases: ['zunyi'], lng: 106.927389, lat: 27.725654 },
  { cityZh: '绵阳', cityEn: 'Mianyang', provinceZh: '四川', aliases: ['mianyang'], lng: 104.679114, lat: 31.467459 },
  { cityZh: '宜昌', cityEn: 'Yichang', provinceZh: '湖北', aliases: ['yichang'], lng: 111.286471, lat: 30.69186 },
  { cityZh: '襄阳', cityEn: 'Xiangyang', provinceZh: '湖北', aliases: ['xiangyang'], lng: 112.144146, lat: 32.042426 },
  { cityZh: '岳阳', cityEn: 'Yueyang', provinceZh: '湖南', aliases: ['yueyang'], lng: 113.128958, lat: 29.357104 },
  { cityZh: '株洲', cityEn: 'Zhuzhou', provinceZh: '湖南', aliases: ['zhuzhou'], lng: 113.133853, lat: 27.827986 },
  { cityZh: '湛江', cityEn: 'Zhanjiang', provinceZh: '广东', aliases: ['zhanjiang'], lng: 110.359377, lat: 21.270708 },
  { cityZh: '汕头', cityEn: 'Shantou', provinceZh: '广东', aliases: ['shantou'], lng: 116.681972, lat: 23.354091 },
  { cityZh: '惠州', cityEn: 'Huizhou', provinceZh: '广东', aliases: ['huizhou'], lng: 114.416196, lat: 23.111847 },
  { cityZh: '中山', cityEn: 'Zhongshan', provinceZh: '广东', aliases: ['zhongshan'], lng: 113.392782, lat: 22.517646 },
  { cityZh: '江门', cityEn: 'Jiangmen', provinceZh: '广东', aliases: ['jiangmen'], lng: 113.081901, lat: 22.578738 },
  { cityZh: '金华', cityEn: 'Jinhua', provinceZh: '浙江', aliases: ['jinhua'], lng: 119.647445, lat: 29.079059 },
  { cityZh: '台州', cityEn: 'Taizhou', provinceZh: '浙江', aliases: ['taizhou'], lng: 121.420757, lat: 28.656386 },
  { cityZh: '嘉兴', cityEn: 'Jiaxing', provinceZh: '浙江', aliases: ['jiaxing'], lng: 120.755486, lat: 30.746129 },
  { cityZh: '湖州', cityEn: 'Huzhou', provinceZh: '浙江', aliases: ['huzhou'], lng: 120.086823, lat: 30.894348 },
  { cityZh: '扬州', cityEn: 'Yangzhou', provinceZh: '江苏', aliases: ['yangzhou'], lng: 119.412966, lat: 32.39421 },
  { cityZh: '盐城', cityEn: 'Yancheng', provinceZh: '江苏', aliases: ['yancheng'], lng: 120.163561, lat: 33.347382 },
  { cityZh: '淮安', cityEn: 'Huai\'an', provinceZh: '江苏', aliases: ['huaian'], lng: 119.113185, lat: 33.551052 },
  { cityZh: '泰州', cityEn: 'Taizhou (Jiangsu)', provinceZh: '江苏', aliases: ['taizhou'], lng: 119.923116, lat: 32.455778 },
  { cityZh: '镇江', cityEn: 'Zhenjiang', provinceZh: '江苏', aliases: ['zhenjiang'], lng: 119.425836, lat: 32.187849 },
  { cityZh: '连云港', cityEn: 'Lianyungang', provinceZh: '江苏', aliases: ['lianyungang'], lng: 119.221611, lat: 34.596653 },
  { cityZh: '芜湖', cityEn: 'Wuhu', provinceZh: '安徽', aliases: ['wuhu'], lng: 118.432941, lat: 31.352859 },
  { cityZh: '蚌埠', cityEn: 'Bengbu', provinceZh: '安徽', aliases: ['bengbu'], lng: 117.388512, lat: 32.916287 },
  { cityZh: '济宁', cityEn: 'Jining', provinceZh: '山东', aliases: ['jining'], lng: 116.587099, lat: 35.414921 },
  { cityZh: '淄博', cityEn: 'Zibo', provinceZh: '山东', aliases: ['zibo'], lng: 118.054927, lat: 36.813487 },
  { cityZh: '威海', cityEn: 'Weihai', provinceZh: '山东', aliases: ['weihai'], lng: 122.120419, lat: 37.513068 },
  { cityZh: '泰安', cityEn: 'Tai\'an', provinceZh: '山东', aliases: ['taian'], lng: 117.087614, lat: 36.200252 },
  { cityZh: '日照', cityEn: 'Rizhao', provinceZh: '山东', aliases: ['rizhao'], lng: 119.526888, lat: 35.416377 },
  { cityZh: '保定', cityEn: 'Baoding', provinceZh: '河北', aliases: ['baoding'], lng: 115.464806, lat: 38.873891 },
  { cityZh: '邯郸', cityEn: 'Handan', provinceZh: '河北', aliases: ['handan'], lng: 114.539085, lat: 36.625656 },
  { cityZh: '秦皇岛', cityEn: 'Qinhuangdao', provinceZh: '河北', aliases: ['qinhuangdao'], lng: 119.600493, lat: 39.935385 },
  { cityZh: '廊坊', cityEn: 'Langfang', provinceZh: '河北', aliases: ['langfang'], lng: 116.683752, lat: 39.538047 },
  { cityZh: '大同', cityEn: 'Datong', provinceZh: '山西', aliases: ['datong'], lng: 113.30001, lat: 40.076763 },
  { cityZh: '鞍山', cityEn: 'Anshan', provinceZh: '辽宁', aliases: ['anshan'], lng: 122.994329, lat: 41.108647 },
  { cityZh: '锦州', cityEn: 'Jinzhou', provinceZh: '辽宁', aliases: ['jinzhou'], lng: 121.127003, lat: 41.095119 },
  { cityZh: '齐齐哈尔', cityEn: 'Qiqihar', provinceZh: '黑龙江', aliases: ['qiqihar'], lng: 123.918186, lat: 47.354348 },
  { cityZh: '大庆', cityEn: 'Daqing', provinceZh: '黑龙江', aliases: ['daqing'], lng: 125.103784, lat: 46.589309 },
  { cityZh: '九江', cityEn: 'Jiujiang', provinceZh: '江西', aliases: ['jiujiang'], lng: 116.00193, lat: 29.705077 },
  { cityZh: '上饶', cityEn: 'Shangrao', provinceZh: '江西', aliases: ['shangrao'], lng: 117.943433, lat: 28.454863 },
  { cityZh: '衡阳', cityEn: 'Hengyang', provinceZh: '湖南', aliases: ['hengyang'], lng: 112.572018, lat: 26.893368 },
  { cityZh: '常德', cityEn: 'Changde', provinceZh: '湖南', aliases: ['changde'], lng: 111.698497, lat: 29.031673 },
  { cityZh: '南阳', cityEn: 'Nanyang', provinceZh: '河南', aliases: ['nanyang'], lng: 112.528321, lat: 32.990833 },
  { cityZh: '开封', cityEn: 'Kaifeng', provinceZh: '河南', aliases: ['kaifeng'], lng: 114.307677, lat: 34.797966 },
  { cityZh: '新乡', cityEn: 'Xinxiang', provinceZh: '河南', aliases: ['xinxiang'], lng: 113.9268, lat: 35.303004 },
  { cityZh: '荆州', cityEn: 'Jingzhou', provinceZh: '湖北', aliases: ['jingzhou'], lng: 112.239741, lat: 30.335165 },
  { cityZh: '北海', cityEn: 'Beihai', provinceZh: '广西', aliases: ['beihai'], lng: 109.120161, lat: 21.481291 },
  { cityZh: '大理', cityEn: 'Dali', provinceZh: '云南', aliases: ['dali'], lng: 100.267638, lat: 25.606486 },
  { cityZh: '丽江', cityEn: 'Lijiang', provinceZh: '云南', aliases: ['lijiang'], lng: 100.225666, lat: 26.855047 },
  { cityZh: '乐山', cityEn: 'Leshan', provinceZh: '四川', aliases: ['leshan'], lng: 103.765568, lat: 29.552106 },
  { cityZh: '宜宾', cityEn: 'Yibin', provinceZh: '四川', aliases: ['yibin'], lng: 104.643215, lat: 28.751769 },
  { cityZh: '南充', cityEn: 'Nanchong', provinceZh: '四川', aliases: ['nanchong'], lng: 106.110698, lat: 30.837793 },
  { cityZh: '德阳', cityEn: 'Deyang', provinceZh: '四川', aliases: ['deyang'], lng: 104.397894, lat: 31.127991 },
  { cityZh: '泸州', cityEn: 'Luzhou', provinceZh: '四川', aliases: ['luzhou'], lng: 105.442258, lat: 28.87181 },
  { cityZh: '舟山', cityEn: 'Zhoushan', provinceZh: '浙江', aliases: ['zhoushan'], lng: 122.207216, lat: 29.985295 },
  { cityZh: '莆田', cityEn: 'Putian', provinceZh: '福建', aliases: ['putian'], lng: 119.007558, lat: 25.431011 },
  { cityZh: '漳州', cityEn: 'Zhangzhou', provinceZh: '福建', aliases: ['zhangzhou'], lng: 117.647481, lat: 24.513025 },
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
