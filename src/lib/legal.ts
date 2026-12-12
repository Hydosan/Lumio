import type { Locale } from '@/lib/i18n';
import { CONTACT_EMAIL } from '@/lib/site';

export type LegalKey = 'privacy' | 'terms' | 'copyright';

export interface LegalDoc {
  title: string;
  lede: string;
  sections: Array<{ heading: string; body: string[] }>;
}

function contactLine(locale: Locale): string {
  if (CONTACT_EMAIL) {
    return locale === 'zh' ? `邮箱：${CONTACT_EMAIL}` : `Email: ${CONTACT_EMAIL}`;
  }
  return locale === 'zh'
    ? '目前请通过投稿页（/submit）的表单联系我们，在备注里写明你的请求和回复方式。'
    : 'For now, reach us through the submission form at /submit: put your request and how to reach you in the notes.';
}

export function getLegalDoc(key: LegalKey, locale: Locale): LegalDoc {
  const contact = contactLine(locale);
  const zh: Record<LegalKey, LegalDoc> = {
    privacy: {
      title: '隐私政策',
      lede: 'LUMIO 不需要注册，也不追踪你。这里写清楚我们会处理哪些数据、为什么，以及你可以怎么做。',
      sections: [
        {
          heading: '我们收集什么',
          body: [
            '浏览网站不需要账号，我们不收集姓名、手机号或邮箱。',
            '你通过投稿表单提交演出时，我们保存你填写的演出信息（标题、艺人、时间、城市、场馆、票价、链接、备注），以及经过单向哈希处理的 IP 地址，只用于限制刷屏提交。原始 IP 不会被保存。',
            '地图每加载一次，我们会给当天的计数加一，用来掌握地图服务的用量。这个计数不包含任何能识别你的信息。',
          ],
        },
        {
          heading: '本地存储与 Cookie',
          body: [
            '我们在你的浏览器里保存一个本地标记（lumio:entry-seen），记住你已经看过开场动画，下次直接进入地图。',
            '只有管理员登录后台时才会设置一个必要的会话 Cookie。我们不使用广告或跨站追踪 Cookie。',
          ],
        },
        {
          heading: '第三方服务',
          body: [
            '地图由 Mapbox 提供，加载地图时你的浏览器会直接向 Mapbox 请求地图数据，Mapbox 按其隐私政策处理这些请求。',
            '网站托管在 Cloudflare，演出数据库托管在 Supabase（日本东京）。它们会为运行服务处理必要的访问日志。',
            '点击“高德导航”或购票链接会离开 LUMIO，前往高德地图或售票平台，适用对方的隐私政策。',
          ],
        },
        {
          heading: '保存多久',
          body: ['演出投稿在审核后保留，用于展示或存档；被拒绝的投稿会定期清理。地图用量计数按天汇总保存。'],
        },
        {
          heading: '你的权利',
          body: [
            '你可以要求查看、更正或删除你提交过的内容。清除浏览器的网站数据即可删除本地标记。',
            contact,
          ],
        },
      ],
    },
    terms: {
      title: '服务条款',
      lede: '使用 LUMIO 即表示你同意以下条款。条款很短，请花一分钟读完。',
      sections: [
        {
          heading: 'LUMIO 是什么',
          body: [
            'LUMIO 是一个免费的说唱演出信息地图，整理来自秀动、小红书等公开渠道和用户投稿的演出信息。',
            'LUMIO 不售票，也不是任何演出的主办方。购票、退票和演出变更请以主办方和官方售票平台为准。',
          ],
        },
        {
          heading: '信息准确性',
          body: [
            '我们尽量保持信息准确及时，但演出时间、票价、阵容和场馆可能变化，地图上的位置也可能只精确到城市。出发前请在官方渠道再确认一次。',
            '因依赖本站信息造成的损失，在法律允许的范围内我们不承担责任。',
          ],
        },
        {
          heading: '投稿规则',
          body: [
            '请只提交真实存在的演出，不要提交违法、侵权、歧视或误导性的内容。我们会审核每一条投稿，可以不经通知拒绝或删除。',
            '提交即表示你同意我们在 LUMIO 上展示这些演出信息。',
          ],
        },
        {
          heading: '合理使用',
          body: ['请不要批量抓取、攻击或干扰网站的正常运行，也不要绕过投稿频率限制。'],
        },
        {
          heading: '条款变更',
          body: ['条款更新后会在本页注明更新日期，继续使用即视为接受新条款。', contact],
        },
      ],
    },
    copyright: {
      title: '版权与下架',
      lede: '海报和演出信息属于它们的创作者和主办方。如果你希望修改或下架某条内容，我们会尽快处理。',
      sections: [
        {
          heading: '内容来源',
          body: [
            '演出信息整理自秀动、小红书等公开页面和用户投稿，每条演出都标明了来源平台，并链接回原始页面。',
            '海报图片版权归主办方和设计师所有，LUMIO 仅以缩略图形式展示，用于帮助观众找到演出。',
          ],
        },
        {
          heading: '申请修改或下架',
          body: [
            '如果你是主办方、艺人、设计师或权利人，希望更正信息或下架海报和演出，请告诉我们演出页面链接、你的身份以及希望怎么处理。核实后我们会尽快修改或删除。',
            contact,
          ],
        },
        {
          heading: '商标',
          body: ['LUMIO 名称和标志属于本站。文中提到的平台和品牌名称归各自所有者所有，提及不代表合作或背书。'],
        },
      ],
    },
  };

  const en: Record<LegalKey, LegalDoc> = {
    privacy: {
      title: 'Privacy policy',
      lede: 'LUMIO needs no account and does not track you. This page says what data we handle, why, and what you can do about it.',
      sections: [
        {
          heading: 'What we collect',
          body: [
            'Browsing needs no account. We do not collect your name, phone number or email.',
            'When you submit a show through the submission form, we store the show details you enter (title, artists, time, city, venue, price, link, notes) and a one-way hash of your IP address, used only to limit spam. We never store the raw IP.',
            'Each time the map loads, we add one to that day’s counter so we can keep an eye on map usage. The counter holds nothing that identifies you.',
          ],
        },
        {
          heading: 'Local storage and cookies',
          body: [
            'We keep one flag in your browser (lumio:entry-seen) so the intro only plays once and later visits open straight onto the map.',
            'A necessary session cookie is set only when an administrator signs in to the dashboard. We use no advertising or cross-site tracking cookies.',
          ],
        },
        {
          heading: 'Third-party services',
          body: [
            'Maps come from Mapbox. When the map loads, your browser requests map data directly from Mapbox, which handles those requests under its own privacy policy.',
            'The site runs on Cloudflare and the show database on Supabase (Tokyo, Japan). Both process the access logs they need to run the service.',
            'Directions (AMap) and ticket links take you off LUMIO to those services, whose privacy policies apply.',
          ],
        },
        {
          heading: 'How long we keep it',
          body: [
            'Submissions are kept after review, for display or as a record; rejected submissions are cleared out periodically. Map-load counts are kept as daily totals.',
          ],
        },
        {
          heading: 'Your rights',
          body: [
            'You can ask to see, correct or delete anything you submitted. Clearing this site’s data in your browser removes the local flag.',
            contact,
          ],
        },
      ],
    },
    terms: {
      title: 'Terms of use',
      lede: 'By using LUMIO you agree to these terms. They are short; please take a minute to read them.',
      sections: [
        {
          heading: 'What LUMIO is',
          body: [
            'LUMIO is a free map of hip-hop and rap shows, gathered from public sources such as ShowStart and Xiaohongshu and from visitor submissions.',
            'LUMIO does not sell tickets and does not organise any show. For tickets, refunds and changes, the organiser and the official ticketing platform have the final word.',
          ],
        },
        {
          heading: 'Accuracy',
          body: [
            'We try to keep listings accurate and current, but times, prices, line-ups and venues change, and some map pins are only accurate to the city. Check the official source before you set off.',
            'To the extent the law allows, we are not liable for losses from relying on information on this site.',
          ],
        },
        {
          heading: 'Submissions',
          body: [
            'Only submit real shows. Do not submit anything illegal, infringing, discriminatory or misleading. We review every submission and may decline or remove any of them without notice.',
            'By submitting, you agree that we may show the listing on LUMIO.',
          ],
        },
        {
          heading: 'Fair use',
          body: ['Do not bulk-scrape, attack or disrupt the site, or get around the submission limits.'],
        },
        {
          heading: 'Changes',
          body: ['When these terms change, this page shows the new date. Continuing to use LUMIO means you accept them.', contact],
        },
      ],
    },
    copyright: {
      title: 'Copyright and takedown',
      lede: 'Posters and listings belong to their creators and organisers. If you want something corrected or taken down, we act quickly.',
      sections: [
        {
          heading: 'Where listings come from',
          body: [
            'Listings are gathered from public pages on ShowStart, Xiaohongshu and similar platforms, and from visitor submissions. Every show names its source platform and links back to the original page.',
            'Poster artwork belongs to the organisers and designers. LUMIO shows it as thumbnails to help people find the show.',
          ],
        },
        {
          heading: 'Asking for a correction or takedown',
          body: [
            'If you are the organiser, artist, designer or rights holder and want a listing corrected or a poster or show removed, send us the show’s page link, who you are, and what you would like done. Once we have checked, we correct or remove it promptly.',
            contact,
          ],
        },
        {
          heading: 'Trademarks',
          body: [
            'The LUMIO name and logo belong to this site. Other platform and brand names belong to their owners; mentioning them does not imply partnership or endorsement.',
          ],
        },
      ],
    },
  };

  return (locale === 'en' ? en : zh)[key];
}
