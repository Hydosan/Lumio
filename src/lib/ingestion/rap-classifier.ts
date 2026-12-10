import type { EventType } from '@/db/schema';

const EXCLUSION_REGEX =
  /脱口秀|单口喜剧|开放麦|相声|评书|话剧|舞台剧|音乐剧|儿童剧|亲子|剧本杀|魔术|二次元宅舞|交响音乐会|钢琴独奏/;

const RAP_SIGNAL_REGEX =
  /说唱|嘻哈|地下说唱|中文说唱|hip[\s-]?hop|\brap\b|rapper|cypher|freestyle|\btrap\b|boom[\s-]?bap|\bdrill\b|old[\s-]?school|说唱派对|说唱专场|battle/i;

export const KNOWN_RAP_ENTITIES = [
  '法老',
  'gai',
  '艾热',
  '早安',
  '盛宇',
  '功夫胖',
  '派克特',
  '马思唯',
  '谢帝',
  '王以太',
  '弹壳',
  'jony j',
  'tizzy t',
  '满舒克',
  '姜云升',
  '刘夫阳',
  '刘聪',
  'capper',
  '罗言',
  '沙一汀',
  '杨和苏',
  'knowknow',
  'psy.p',
  'higher brothers',
  'digi ghetto',
  '活死人',
  'sup music',
  'nous',
  'mdsk',
  'ayo',
  'gosh',
  'w8ves',
  'free-out',
  'asen',
  '艾志恒',
  'mac ova seas',
  'kafe.hu',
  '小青龙',
  '大傻',
  'vava',
  '万妮达',
  '乃万',
  '欧阳靖',
  'mc hotdog',
  '热狗',
  '顽童',
  '瘦子',
  '蛋堡',
  '国蛋',
  '黄旭',
  '宝石gem',
  'thomeboydontkill',
  '直火帮',
  'feezy',
  'wiz_h',
  '左元杰',
  'step.jad',
  '李大奔',
  'rapeter',
  '连麻',
  '诺米',
  '揽佬',
  '秃子2z',
  'nobreath',
];

export function extractKnownRapArtists(text: string): string[] {
  const lower = text.toLowerCase();
  const matched = new Set<string>();
  for (const entity of KNOWN_RAP_ENTITIES) {
    if (lower.includes(entity)) {
      matched.add(entity);
    }
  }
  return Array.from(matched);
}

export function isRapEvent(
  item: { title: string; artists: string[]; rawDescription?: string },
  options: { trustedHipHop: boolean },
): boolean {
  const haystack = `${item.title} ${item.artists.join(' ')} ${item.rawDescription ?? ''}`;

  if (EXCLUSION_REGEX.test(haystack)) {
    return false;
  }

  if (options.trustedHipHop) {
    return true;
  }

  if (RAP_SIGNAL_REGEX.test(haystack)) {
    return true;
  }

  const lower = haystack.toLowerCase();
  return KNOWN_RAP_ENTITIES.some((entity) => lower.includes(entity));
}

export function classifyEventType(title: string, venueName: string): EventType {
  const combined = `${title} ${venueName}`.toLowerCase();

  if (/音乐节|嘉年华|festival|ayo|mdsk|草莓|麦田|泡泡岛|仙人掌/.test(combined)) {
    return 'festival';
  }

  if (/体育场|体育馆|竞技场|奥体|大舞台|会展中心|演艺中心|arena|stadium|dome/.test(combined)) {
    return 'concert';
  }

  return 'livehouse';
}
