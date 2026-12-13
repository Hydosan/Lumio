export type Locale = 'zh' | 'en';

export interface Messages {
  brand: {
    name: string;
    short: string;
  };
  header: {
    backHome: string;
    searchPlaceholder: string;
    submitShow: string;
    admin: string;
    allChina: string;
    syncedPrefix: string;
    neverSynced: string;
    liveCountSuffix: string;
    dbNotConfigured: string;
    filtersLabel: string;
    settingsLabel: string;
    languageLabel: string;
    mapStyleLabel: string;
    mapStyles: Record<'paper' | 'dark' | 'streets' | 'satellite', string>;
    searchSuggestions: {
      cities: string;
      artists: string;
      shows: string;
      empty: string;
    };
  };
  filters: {
    allDates: string;
    tonight: string;
    weekend: string;
    next30d: string;
    dateRangeLabel: string;
    fromLabel: string;
    toLabel: string;
    clearRange: string;
    allTypes: string;
    livehouse: string;
    concert: string;
    festival: string;
    priceLabel: string;
    allPrices: string;
    freePrice: string;
    under150: string;
    under300: string;
    clearAll: string;
    dateLabel: string;
    typeLabel: string;
    cityLabel: string;
    moreCities: string;
    fewerCities: string;
  };
  map: {
    loading: string;
    missingTokenTitle: string;
    missingTokenBody: string;
    multiShowSuffix: string;
    coordExact: string;
    coordAddress: string;
    coordCity: string;
    quickDatesLabel: string;
    quickAll: string;
    fitAll: string;
    focusMap: string;
    showList: string;
  };
  list: {
    kicker: string;
    allShowsBack: string;
    groupToday: string;
    groupTomorrow: string;
    groupThisWeek: string;
    groupLater: string;
    entryPass: string;
    seeMore: string;
    viewPost: string;
    collapse: string;
    expand: string;
    tabAll: string;
    tabInView: string;
    tabSaved: string;
    locateMe: string;
    tonightBadge: string;
    emptyTitle: string;
    emptyBody: string;
    emptySavedTitle: string;
    emptySavedBody: string;
    emptyInViewBody: string;
    emptyDbTitle: string;
    emptyDbBody: string;
    priceTbd: string;
  };
  drawer: {
    close: string;
    backLabel: string;
    artists: string;
    dateTimeLabel: string;
    venueLabel: string;
    admissionLabel: string;
    serialLabel: string;
    openInAmap: string;
    sourceLabel: string;
    getTickets: string;
    noTicketLink: string;
    moreAtVenue: string;
    coordNoteCityFallback: string;
    share: string;
    copied: string;
    addToCalendar: string;
    saveShow: string;
    savedShow: string;
    venueLineup: string;
    tourRouteActive: string;
  };
  submit: {
    title: string;
    subtitle: string;
    eventTitle: string;
    eventTitlePlaceholder: string;
    artists: string;
    artistsPlaceholder: string;
    eventType: string;
    city: string;
    cityPlaceholder: string;
    venueName: string;
    venuePlaceholder: string;
    address: string;
    addressPlaceholder: string;
    startTime: string;
    priceMin: string;
    priceMax: string;
    platform: string;
    ticketUrl: string;
    posterUrl: string;
    notes: string;
    cancel: string;
    submitBtn: string;
    submitting: string;
    successTitle: string;
    successBody: string;
    submitAnother: string;
    skipToForm: string;
    platforms: Record<'damai' | 'maoyan' | 'showstart' | 'xiaohongshu' | 'wechat' | 'other', string>;
  };
  extra: {
    /** "{artist}" is replaced with the artist's name. */
    hotLabel: string;
    hotShows: string;
    originalTitle: string;
    navArtists: string;
    artistsTitle: string;
    artistsLede: string;
    hotArtists: string;
    touringArtists: string;
    /** "{n}" is replaced with the number. */
    stopsCount: string;
    citiesCount: string;
    tourRoute: string;
    routeOnMap: string;
    tourStops: string;
    artistNotFound: string;
    artistNotFoundBody: string;
    jumpTo: string;
    /** "{n}" is replaced with the number. */
    showAllInGroup: string;
    groupNextWeek: string;
    homeHeading: string;
  };
  landing: {
    loading: string;
    skip: string;
    taglineTop: string;
    taglineBottom: string;
    regionTop: string;
    regionBottom: string;
    headlineTop: string;
    headlineBottom: string;
    enterMap: string;
    navMap: string;
    navShows: string;
    navCities: string;
    navSubmit: string;
    micHint: string;
  };
  pages: {
    navMap: string;
    navShows: string;
    navCities: string;
    showsTitle: string;
    citiesTitle: string;
    citiesLede: string;
    showsLede: string;
    viewOnMap: string;
    showsCount: string;
    venuesCount: string;
    venues: string;
    moreAtVenue: string;
    moreInCity: string;
    noShows: string;
    noShowsHint: string;
    showNotFound: string;
    showNotFoundBody: string;
    cityNotFound: string;
    fullPage: string;
    allShows: string;
    noShowsYet: string;
    navSubmit: string;
    submitTitle: string;
    submitLede: string;
    filterCity: string;
    filterDate: string;
    filterType: string;
    filterPrice: string;
    allCities: string;
    anyTime: string;
    anyType: string;
    anyPrice: string;
    priceFree: string;
    priceUnder: string;
    searchPlaceholder: string;
    searchBtn: string;
    clearFilters: string;
    matchingShows: string;
    noMatches: string;
    noMatchesHint: string;
    expandPoster: string;
    closePoster: string;
    zoomPoster: string;
    filtersBtn: string;
    showResults: string;
    share: string;
    linkCopied: string;
    save: string;
    saved: string;
    savedShows: string;
    addToCalendar: string;
    dragHandle: string;
    nextShow: string;
    prevShow: string;
    upNext: string;
  };
}

export const MESSAGES: Record<Locale, Messages> = {
  zh: {
    brand: {
      name: 'LUMIO',
      short: 'LUMIO',
    },
    header: {
      backHome: '首页',
      searchPlaceholder: '搜索歌手、巡演、LIVEHOUSE 或城市...',
      submitShow: '提交演出',
      admin: '管理后台',
      allChina: '全国',
      syncedPrefix: '更新于',
      neverSynced: '等待首次同步',
      liveCountSuffix: '场演出',
      dbNotConfigured: '数据库未连接',
      filtersLabel: '筛选',
      settingsLabel: '设置',
      languageLabel: '界面语言',
      mapStyleLabel: '地图底图',
      mapStyles: {
        paper: '纸感',
        dark: '墨黑',
        streets: '街道',
        satellite: '卫星',
      },
      searchSuggestions: {
        cities: '热门城市',
        artists: '相关艺人',
        shows: '现场演出',
        empty: '未找到匹配建议',
      },
    },
    filters: {
      allDates: '全部时间',
      tonight: '今晚',
      weekend: '本周末',
      next30d: '近30天',
      dateRangeLabel: '自定义日期范围',
      fromLabel: '开始',
      toLabel: '结束',
      clearRange: '清除日期',
      allTypes: '全部',
      livehouse: 'Livehouse',
      concert: '演唱会',
      festival: '音乐节',
      priceLabel: '票价',
      allPrices: '不限',
      freePrice: '免费',
      under150: '≤¥150',
      under300: '≤¥300',
      clearAll: '重置全部',
      dateLabel: '时间',
      typeLabel: '类型',
      cityLabel: '城市',
      moreCities: '更多城市',
      fewerCities: '收起',
    },
    map: {
      loading: '地图载入中',
      missingTokenTitle: '缺少 MAPBOX TOKEN',
      missingTokenBody: '请在 .env.local 中设置 NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN 以加载矢量地图。',
      multiShowSuffix: '场',
      coordExact: '精准场馆',
      coordAddress: '地址解析',
      coordCity: '城市中心',
      quickDatesLabel: '按日期筛选',
      quickAll: '全部',
      fitAll: '查看全部演出',
      focusMap: '放大地图',
      showList: '显示列表',
    },
    list: {
      kicker: '近期演出',
      allShowsBack: '全部演出',
      groupToday: '今天',
      groupTomorrow: '明天',
      groupThisWeek: '本周',
      groupLater: '之后',
      entryPass: '/ LUMIO -CHINA /',
      seeMore: '查看详情',
      viewPost: '小红书原帖',
      collapse: '收起卡片',
      expand: '展开卡片',
      tabAll: '全部',
      tabInView: '视野内',
      tabSaved: '想去',
      locateMe: '附近',
      tonightBadge: '今晚',
      emptyTitle: '暂无符合条件的演出',
      emptyBody: '试试调整日期或城市筛选，或在设置中提交大麦/小红书/地下演出。',
      emptySavedTitle: '还没有想去的演出',
      emptySavedBody: '在演出详情里点「想去」，它就会出现在这里。',
      emptyInViewBody: '当前地图视野内暂无演出，缩放或拖动地图查看更多。',
      emptyDbTitle: '等待数据库连接',
      emptyDbBody: '请先配置 DATABASE_URL 并运行同步任务以拉取真实演出。',
      priceTbd: '待定',
    },
    drawer: {
      close: '关闭',
      backLabel: '⏎ 返回',
      artists: '参演阵容',
      dateTimeLabel: '演出时间',
      venueLabel: '城市 · 场馆',
      admissionLabel: '票价',
      serialLabel: '编号',
      openInAmap: '高德导航',
      sourceLabel: '来源',
      getTickets: '立即购票',
      noTicketLink: '暂无链接',
      moreAtVenue: '同场馆近期演出',
      coordNoteCityFallback: '暂未匹配精确场馆坐标，当前落点位于城市中心。',
      share: '分享',
      copied: '已复制',
      addToCalendar: '.ICS 日历',
      saveShow: '收藏',
      savedShow: '已收藏',
      venueLineup: '同场馆场次',
      tourRouteActive: '巡演路线：按日期连线',
    },
    submit: {
      title: '提交说唱演出',
      subtitle: '补充大麦、猫眼、小红书或地下巡演，自动查重并定位上架。',
      eventTitle: '演出名称 *',
      eventTitlePlaceholder: '例如：法老 2026 全国巡演 成都站',
      artists: '参演艺人（斜杠 / 或逗号分隔）',
      artistsPlaceholder: '例如：法老 / 秃子2Z',
      eventType: '演出类型 *',
      city: '城市 *',
      cityPlaceholder: '选择或输入城市',
      venueName: '场馆名称 *',
      venuePlaceholder: '输入 LIVEHOUSE 或体育馆自动补全',
      address: '详细地址（可选）',
      addressPlaceholder: '填写街道地址提升定位精准度',
      startTime: '开演时间（北京时间）*',
      priceMin: '最低票价 (¥)',
      priceMax: '最高票价 (¥)',
      platform: '来源平台 *',
      ticketUrl: '购票 / 原文链接 *',
      posterUrl: '海报图片链接（留空则使用国潮默认海报）',
      notes: '备注（可选）',
      cancel: '取消',
      submitBtn: '提交审核',
      submitting: '提交中...',
      successTitle: '提交成功',
      successBody: '已进入审核队列，通过后将自动查重并上架地图。',
      submitAnother: '继续提交',
      skipToForm: '直接填写表单',
      platforms: {
        damai: '大麦 DAMAI',
        maoyan: '猫眼 MAOYAN',
        showstart: '秀动 SHOWSTART',
        xiaohongshu: '小红书 REDNOTE',
        wechat: '微信公众号',
        other: '其他 / 地下海报',
      },
    },
    pages: {
      navMap: '地图',
      navShows: '演出',
      navCities: '城市',
      showsTitle: '近期演出',
      citiesTitle: '城市',
      citiesLede: '每座城市接下来的说唱现场。',
      showsLede: '全国接下来的说唱现场，按日期排好。',
      viewOnMap: '在地图上查看',
      showsCount: '场演出',
      venuesCount: '个场馆',
      venues: '场馆',
      moreAtVenue: '同场地',
      moreInCity: '同城演出',
      noShows: '这里暂时还没有演出。',
      noShowsHint: '过几天再来看看，或者投稿一场。',
      showNotFound: '找不到这场演出',
      showNotFoundBody: '它可能已经结束下线，或者链接有误。',
      cityNotFound: '找不到这座城市',
      fullPage: '演出页面',
      allShows: '全部演出',
      noShowsYet: '暂无演出',
      navSubmit: '投稿',
      submitTitle: '投稿一场演出',
      submitLede: '知道一场还没上 LUMIO 的说唱现场？填好下面的信息，审核通过后就会出现在地图上。',
      filterCity: '城市',
      filterDate: '时间',
      filterType: '类型',
      filterPrice: '票价',
      allCities: '全部城市',
      anyTime: '全部时间',
      anyType: '全部类型',
      anyPrice: '不限',
      priceFree: '免费',
      priceUnder: '{n} 元以下',
      searchPlaceholder: '搜索歌手、巡演或场馆…',
      searchBtn: '搜索',
      clearFilters: '清除筛选',
      matchingShows: '场符合',
      noMatches: '没有符合条件的演出。',
      noMatchesHint: '换个城市或时间试试，或者清除筛选。',
      expandPoster: '放大海报',
      closePoster: '关闭',
      zoomPoster: '点按放大',
      filtersBtn: '筛选',
      showResults: '查看 {n} 场演出',
      share: '分享',
      linkCopied: '链接已复制',
      save: '想去',
      saved: '已想去',
      savedShows: '想去',
      addToCalendar: '加入日历',
      dragHandle: '拖动展开或收起',
      nextShow: '下一场',
      prevShow: '上一场',
      upNext: '最近的演出',
    },
    extra: {
      hotLabel: '热门艺人：{artist}',
      hotShows: '热门',
      originalTitle: '原标题',
      navArtists: '艺人',
      artistsTitle: '艺人',
      artistsLede: '正在全国巡演的说唱艺人，按场次排列。',
      hotArtists: '热门艺人',
      touringArtists: '巡演中',
      stopsCount: '{n} 站',
      citiesCount: '{n} 座城市',
      tourRoute: '巡演路线',
      routeOnMap: '在地图上看路线',
      tourStops: '巡演站点',
      artistNotFound: '没有找到这位艺人的近期演出',
      artistNotFoundBody: '可能还没有公布新的演出。看看其他正在巡演的艺人。',
      jumpTo: '跳到',
      showAllInGroup: '显示全部 {n} 场',
      groupNextWeek: '下周',
      homeHeading: 'LUMIO 全国说唱现场地图',
    },
    landing: {
      loading: 'LOADING...',
      skip: '跳过...',
      taglineTop: '今晚，',
      taglineBottom: '说唱就在现场。',
      regionTop: '/ 来自地下，',
      regionBottom: '遍布全国。/',
      headlineTop: '找到你的',
      headlineBottom: '下一场现场',
      enterMap: '进入地图',
      navMap: '演出地图',
      navShows: '近期演出',
      navCities: '城市',
      navSubmit: '投稿',
      micHint: '点一下麦克风',
    },
  },
  en: {
    brand: {
      name: 'LUMIO',
      short: 'LUMIO',
    },
    header: {
      backHome: 'Home',
      searchPlaceholder: 'Search artist, tour, venue or city',
      submitShow: 'SUBMIT SHOW',
      admin: 'ADMIN',
      allChina: 'ALL CHINA',
      syncedPrefix: 'SYNCED',
      neverSynced: 'NOT SYNCED',
      liveCountSuffix: 'SHOWS',
      dbNotConfigured: 'DB UNCONFIGURED',
      filtersLabel: 'FILTERS',
      settingsLabel: 'SETTINGS',
      languageLabel: 'LANGUAGE',
      mapStyleLabel: 'MAP SURFACE',
      mapStyles: {
        paper: 'Paper',
        dark: 'Ink',
        streets: 'Streets',
        satellite: 'Satellite',
      },
      searchSuggestions: {
        cities: 'CITIES',
        artists: 'ARTISTS',
        shows: 'LIVE SHOWS',
        empty: 'NO SUGGESTIONS',
      },
    },
    filters: {
      allDates: 'ALL',
      tonight: 'TONIGHT',
      weekend: 'WEEKEND',
      next30d: '30D',
      dateRangeLabel: 'CUSTOM DATE RANGE',
      fromLabel: 'FROM',
      toLabel: 'TO',
      clearRange: 'CLEAR',
      allTypes: 'ALL',
      livehouse: 'LIVEHOUSE',
      concert: 'CONCERT',
      festival: 'FESTIVAL',
      priceLabel: 'Price',
      allPrices: 'Any',
      freePrice: 'Free',
      under150: '≤¥150',
      under300: '≤¥300',
      clearAll: 'RESET ALL',
      dateLabel: 'DATE',
      typeLabel: 'TYPE',
      cityLabel: 'CITY',
      moreCities: 'More cities',
      fewerCities: 'Show fewer',
    },
    map: {
      loading: 'Loading map',
      missingTokenTitle: 'MAPBOX TOKEN MISSING',
      missingTokenBody: 'Set NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN in .env.local to enable Mapbox tiles.',
      multiShowSuffix: 'SHOWS',
      coordExact: 'EXACT VENUE',
      coordAddress: 'ADDRESS',
      coordCity: 'CITY CENTER',
      quickDatesLabel: 'Filter by date',
      quickAll: 'All',
      fitAll: 'See all shows',
      focusMap: 'Expand map',
      showList: 'Show list',
    },
    list: {
      kicker: 'LIVE SHOWS',
      allShowsBack: 'All shows',
      groupToday: 'Today',
      groupTomorrow: 'Tomorrow',
      groupThisWeek: 'This week',
      groupLater: 'Later',
      entryPass: '/ LUMIO -CHINA /',
      seeMore: 'SEE MORE',
      viewPost: 'VIEW POST',
      collapse: 'COLLAPSE',
      expand: 'EXPAND',
      tabAll: 'All',
      tabInView: 'In view',
      tabSaved: 'Saved',
      locateMe: 'Near me',
      tonightBadge: 'TONIGHT',
      emptyTitle: 'NO MATCHING SHOWS',
      emptyBody: 'Adjust filters or submit a Damai / Xiaohongshu / underground flyer from Settings.',
      emptySavedTitle: 'No saved shows yet',
      emptySavedBody: 'Tap “Want to go” on any show and it will appear here.',
      emptyInViewBody: 'Pan or zoom out on the map to bring more live shows into view.',
      emptyDbTitle: 'DATABASE REQUIRED',
      emptyDbBody: 'Configure DATABASE_URL and run the sync pipeline first.',
      priceTbd: 'TBD',
    },
    drawer: {
      close: 'CLOSE',
      backLabel: '⏎ BACK',
      artists: 'LINEUP',
      dateTimeLabel: 'DATE & TIME',
      venueLabel: 'CITY · VENUE',
      admissionLabel: 'ADMISSION',
      serialLabel: 'SERIAL NO.',
      openInAmap: 'AMAP NAV',
      sourceLabel: 'SOURCE',
      getTickets: 'GET TICKETS',
      noTicketLink: 'NO LINK',
      moreAtVenue: 'MORE AT THIS VENUE',
      coordNoteCityFallback: 'Exact venue coordinates unavailable; pinned at city centroid.',
      share: 'SHARE',
      copied: 'COPIED',
      addToCalendar: 'ADD .ICS',
      saveShow: 'SAVE',
      savedShow: 'SAVED',
      venueLineup: 'VENUE LINEUP',
      tourRouteActive: 'Tour stops joined in date order',
    },
    submit: {
      title: 'SUBMIT A RAP SHOW',
      subtitle: 'Add a Damai, Maoyan, Xiaohongshu, or underground gig. Auto-deduped & geocoded on approval.',
      eventTitle: 'SHOW TITLE *',
      eventTitlePlaceholder: 'E.G. PHARAOH 2026 CHINA TOUR - CHENGDU',
      artists: 'ARTISTS (SEPARATED BY / OR ,)',
      artistsPlaceholder: 'E.G. PHARAOH / 秃子2Z',
      eventType: 'SHOW TYPE *',
      city: 'CITY *',
      cityPlaceholder: 'SELECT CITY',
      venueName: 'VENUE NAME *',
      venuePlaceholder: 'TYPE LIVEHOUSE OR ARENA TO AUTOCOMPLETE',
      address: 'STREET ADDRESS (OPTIONAL)',
      addressPlaceholder: 'IMPROVES GEOCODING ACCURACY',
      startTime: 'START TIME (CST) *',
      priceMin: 'MIN PRICE (¥)',
      priceMax: 'MAX PRICE (¥)',
      platform: 'SOURCE PLATFORM *',
      ticketUrl: 'TICKET / SOURCE URL *',
      posterUrl: 'POSTER URL (OPTIONAL — USES DEFAULT CN FLYER)',
      notes: 'NOTES (OPTIONAL)',
      cancel: 'CANCEL',
      submitBtn: 'SUBMIT',
      submitting: 'SUBMITTING...',
      successTitle: 'SUBMITTED',
      successBody: 'Your show is in the moderation queue.',
      submitAnother: 'SUBMIT ANOTHER',
      skipToForm: 'SKIP TO FORM',
      platforms: {
        damai: 'DAMAI (大麦)',
        maoyan: 'MAOYAN (猫眼)',
        showstart: 'SHOWSTART (秀动)',
        xiaohongshu: 'XIAOHONGSHU (小红书)',
        wechat: 'WECHAT (公众号)',
        other: 'OTHER / FLYER',
      },
    },
    pages: {
      navMap: 'Map',
      navShows: 'Shows',
      navCities: 'Cities',
      showsTitle: 'Upcoming shows',
      citiesTitle: 'Cities',
      citiesLede: 'What’s coming up in each city.',
      showsLede: 'Every upcoming hip-hop show in China, by date.',
      viewOnMap: 'View on map',
      showsCount: 'shows',
      venuesCount: 'venues',
      venues: 'Venues',
      moreAtVenue: 'Same venue',
      moreInCity: 'More in this city',
      noShows: 'No shows here yet.',
      noShowsHint: 'Check back in a few days, or submit one.',
      showNotFound: 'Show not found',
      showNotFoundBody: 'It may have ended and been taken down, or the link is wrong.',
      cityNotFound: 'City not found',
      fullPage: 'Show page',
      allShows: 'All shows',
      noShowsYet: 'No shows yet',
      navSubmit: 'Submit',
      submitTitle: 'Submit a show',
      submitLede: 'Know a hip-hop show that isn’t on LUMIO yet? Fill in the details below and it goes on the map once it’s checked.',
      filterCity: 'City',
      filterDate: 'When',
      filterType: 'Type',
      filterPrice: 'Price',
      allCities: 'All cities',
      anyTime: 'Any time',
      anyType: 'Any type',
      anyPrice: 'Any',
      priceFree: 'Free',
      priceUnder: 'Under ¥{n}',
      searchPlaceholder: 'Search artists, tours or venues…',
      searchBtn: 'Search',
      clearFilters: 'Clear filters',
      matchingShows: 'matching',
      noMatches: 'No shows match these filters.',
      noMatchesHint: 'Try another city or date, or clear the filters.',
      expandPoster: 'Enlarge poster',
      closePoster: 'Close',
      zoomPoster: 'Tap to zoom',
      filtersBtn: 'Filters',
      showResults: 'Show {n} shows',
      share: 'Share',
      linkCopied: 'Link copied',
      save: 'Want to go',
      saved: 'Going',
      savedShows: 'Saved',
      addToCalendar: 'Add to calendar',
      dragHandle: 'Drag to expand or collapse',
      nextShow: 'Next show',
      prevShow: 'Previous show',
      upNext: 'Coming up',
    },
    extra: {
      hotLabel: 'Top artist: {artist}',
      hotShows: 'Hot',
      originalTitle: 'Original title',
      navArtists: 'Artists',
      artistsTitle: 'Artists',
      artistsLede: 'Rappers on tour across China, busiest first.',
      hotArtists: 'Top artists',
      touringArtists: 'On tour',
      stopsCount: '{n} stops',
      citiesCount: '{n} cities',
      tourRoute: 'Tour route',
      routeOnMap: 'See the route on the map',
      tourStops: 'Tour stops',
      artistNotFound: 'No upcoming shows for this artist',
      artistNotFoundBody: 'New dates may not be out yet. See who else is on tour.',
      jumpTo: 'Jump to',
      showAllInGroup: 'Show all {n}',
      groupNextWeek: 'Next week',
      homeHeading: 'LUMIO, a map of hip-hop shows across China',
    },
    landing: {
      loading: 'LOADING...',
      skip: 'Skip...',
      taglineTop: "It's showtime",
      taglineBottom: 'across China.',
      regionTop: '/ From the',
      regionBottom: 'underground up./',
      headlineTop: 'Find your',
      headlineBottom: 'next live show',
      enterMap: 'ENTER MAP',
      navMap: 'MAP',
      navShows: 'SHOWS',
      navCities: 'CITIES',
      navSubmit: 'SUBMIT',
      micHint: 'Tap the mic',
    },
  },
};
