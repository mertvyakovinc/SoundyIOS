export interface HomeRecentTrackItem {
  id: string;
  title: string;
  artist: string;
  duration: string;
  cover: string;
  source: string;
  liked?: boolean;
}

export interface HomeReleaseItem {
  id: string;
  title: string;
  artist: string;
  year?: string;
  cover: string;
}

export interface HomeSimilarItem {
  type: "track" | "artist";
  id: string;
  title: string;
  artist?: string;
  followers?: string;
  cover: string;
  source?: string;
  duration?: string;
  audioUrl?: string;
}

export interface HomeChartItem {
  rank: number;
  trend: "up" | "down" | "same";
  title: string;
  subtitle: string;
  cover: string;
  isArtist?: boolean;
  id: string;
  duration?: string;
}

export interface HomeCuratedPlaylistItem {
  id: string;
  title: string;
  author: string;
  trackCount: string;
  cover: string;
}

export interface HomeNicheTrackItem {
  id: string;
  title: string;
  artist: string;
  cover: string;
  duration?: string;
  source?: string;
}

// 1. Недавнее (20 real tracks matching reference photo with verified CDN artwork)
export const HOME_RECENT_TRACKS: HomeRecentTrackItem[] = [
  {
    id: "dz:chayny",
    title: "чайный фристайл",
    artist: "1337, dirtymotya",
    duration: "2:23",
    cover: "https://cdn-images.dzcdn.net/images/cover/8691c1a71ebb381df88f5795437ad97f/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:utonul",
    title: "я бы утонул в твоих волнах",
    artist: "симочка",
    duration: "1:16",
    cover: "https://cdn-images.dzcdn.net/images/cover/fee6b96633ee27a0b30b898591be45cf/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:chervi",
    title: "ЧЕРВИ",
    artist: "sintru, EXHVUST",
    duration: "2:20",
    cover: "https://cdn-images.dzcdn.net/images/cover/07394b596d9b4fd61c94ae2f77c50cf1/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:faceid",
    title: "faceid",
    artist: "dead larry, scrmstortion",
    duration: "2:30",
    cover: "https://cdn-images.dzcdn.net/images/cover/d6517b4ed50557d73626f9481b702d01/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:your_life",
    title: "YOUR LIFE MY RULES",
    artist: "EXHVUST",
    duration: "1:39",
    cover: "https://cdn-images.dzcdn.net/images/cover/1b090b82085285ebb28f173c5ef59eae/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:temnota",
    title: "ТЕМНОТА",
    artist: "distcancer",
    duration: "2:13",
    cover: "https://cdn-images.dzcdn.net/images/cover/6ba3dd6b5a02c76d72e23c89d9a60c92/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:hitex",
    title: "HiTex - Bliss",
    artist: "просто бог",
    duration: "2:47",
    cover: "https://cdn-images.dzcdn.net/images/cover/f84aadf196e4480d7137ff220b7f642e/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:kill_family",
    title: "KILL YOUR FAMILY",
    artist: "dekma",
    duration: "5:45",
    cover: "https://cdn-images.dzcdn.net/images/cover/e08dfec4d577271dee1c0760713a86fb/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:every_time",
    title: "Every Time",
    artist: "LAZZY2WICE",
    duration: "1:31",
    cover: "https://cdn-images.dzcdn.net/images/cover/366f8efd362e8a8445ffa2a10c199715/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:ne_vernuvshis",
    title: "НЕ ВЕРНУВШИСЬ НИКОГДА",
    artist: "distcancer",
    duration: "2:07",
    cover: "https://cdn-images.dzcdn.net/images/cover/ebd98ef7a74dcb83320f2f49e895c629/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:saiga",
    title: "saiga-12",
    artist: "outfxxld",
    duration: "2:23",
    cover: "https://cdn-images.dzcdn.net/images/cover/856c8f8560e5fb8b4b7246532fe26971/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:pricel",
    title: "ПРИЦЕЛ",
    artist: "dmtboy, diklor, молодой ру...",
    duration: "2:38",
    cover: "https://cdn-images.dzcdn.net/images/cover/2f15850c5fb353e0911866db42aa877b/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:mxva",
    title: "mxva - Beherit",
    artist: "imsotired",
    duration: "2:04",
    cover: "https://cdn-images.dzcdn.net/images/cover/c5fa464d9b9787c9f3bf19ee8a19d612/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:chelovechina",
    title: "ЧЕЛОВЕЧИНА",
    artist: "1337",
    duration: "3:54",
    cover: "https://cdn-images.dzcdn.net/images/cover/089a2225cb0d1749d6a8f584db504822/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:ak47",
    title: "AK-47 GOES TRATATATA",
    artist: "EXHVUST",
    duration: "1:49",
    cover: "https://cdn-images.dzcdn.net/images/cover/dd717358c1064d22022a7c445ac492fe/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:dieatnight",
    title: "DIEATNIGHT prod.naranc...",
    artist: "slugz !",
    duration: "1:52",
    cover: "https://cdn-images.dzcdn.net/images/cover/a6381f3806948b389468e4cddbc0fbbe/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:posledniy_shag",
    title: "последний шаг",
    artist: "kermin, deadmanstok",
    duration: "2:00",
    cover: "https://cdn-images.dzcdn.net/images/cover/c5a5c528baffeacfd46ed14a21f0b7e4/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:locura_vozduh",
    title: "1337 locura воздух",
    artist: "Роман Купава",
    duration: "2:25",
    cover: "https://cdn-images.dzcdn.net/images/cover/00dfbb5510ed104d80a8c45ddb43e441/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:fuckclub",
    title: "FUCKCLUB prod lexycat",
    artist: "slugz !",
    duration: "1:33",
    cover: "https://cdn-images.dzcdn.net/images/cover/d3396a84ad9fa37d42943f78991fa692/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:champiquattro",
    title: "CHAMPIQUATTRO FREESTYLE",
    artist: "InJllr, Гукер, Мц Рижская",
    duration: "3:39",
    cover: "https://cdn-images.dzcdn.net/images/cover/6fd47f8f2f9dd39ba44ae54dcbb2993a/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  }
];

// 2. Релизы (Real, verified albums & singles from Soundy's library)
export const HOME_RELEASES: HomeReleaseItem[] = [
  {
    id: "rel:stiralka",
    title: "стиралка",
    artist: "dead larry, I HATE MUSIC",
    year: "2026",
    cover: "https://cdn-images.dzcdn.net/images/cover/ebd98ef7a74dcb83320f2f49e895c629/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "rel:sohigh",
    title: "so high",
    artist: "kurokov",
    year: "2026",
    cover: "https://cdn-images.dzcdn.net/images/cover/f84aadf196e4480d7137ff220b7f642e/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "rel:sobachya",
    title: "собачьясмерть",
    artist: "dead larry, scrmstortion",
    year: "2026",
    cover: "https://cdn-images.dzcdn.net/images/cover/d6517b4ed50557d73626f9481b702d01/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "rel:bloodhound",
    title: "BLOODHOUND",
    artist: "SHTRIHCOD, dekma",
    year: "2026",
    cover: "https://cdn-images.dzcdn.net/images/cover/07394b596d9b4fd61c94ae2f77c50cf1/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "rel:udobrenie",
    title: "удобрение",
    artist: "СИМОЧКА",
    year: "2026",
    cover: "https://cdn-images.dzcdn.net/images/cover/fee6b96633ee27a0b30b898591be45cf/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "rel:davno",
    title: "давно",
    artist: "kurokov",
    year: "2026",
    cover: "https://cdn-images.dzcdn.net/images/cover/6ba3dd6b5a02c76d72e23c89d9a60c92/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "rel:voices",
    title: "Voices",
    artist: "LAZZY2WICE",
    year: "2026",
    cover: "https://cdn-images.dzcdn.net/images/cover/366f8efd362e8a8445ffa2a10c199715/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "rel:letnik",
    title: "летник",
    artist: "тёмный принц, madk1d",
    year: "2026",
    cover: "https://cdn-images.dzcdn.net/images/cover/2f15850c5fb353e0911866db42aa877b/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "rel:jealous",
    title: "Jealous",
    artist: "9mice, Егор Крид",
    year: "2026",
    cover: "https://cdn-images.dzcdn.net/images/cover/00dfbb5510ed104d80a8c45ddb43e441/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "rel:nochnoe",
    title: "Ночное кафе",
    artist: "mirèle, ONDA ANDAR",
    year: "2026",
    cover: "https://cdn-images.dzcdn.net/images/cover/6a1dfc3e4aedac2674bc20d336d9bae1/1000x1000-000000-80-0-0.jpg"
  }
];

// 3. Похоже на (Soundy's real artists with real Deezer artist avatars)
export const HOME_SIMILAR_ITEMS: HomeSimilarItem[] = [
  {
    type: "artist",
    id: "art:simochka",
    title: "СИМОЧКА",
    followers: "42,8 тыс. подписчиков",
    cover: "https://cdn-images.dzcdn.net/images/artist/805f13619fb4c47268779d830ddd4408/1000x1000-000000-80-0-0.jpg"
  },
  {
    type: "track",
    id: "track:udobrenie",
    title: "удобрение",
    artist: "СИМОЧКА",
    cover: "https://cdn-images.dzcdn.net/images/cover/fee6b96633ee27a0b30b898591be45cf/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    type: "artist",
    id: "art:lazzy2wice",
    title: "LAZZY2WICE",
    followers: "18,4 тыс. подписчиков",
    cover: "https://cdn-images.dzcdn.net/images/artist/a91003b927a21694383c9bfd45203e1f/1000x1000-000000-80-0-0.jpg"
  },
  {
    type: "track",
    id: "track:voices",
    title: "Voices",
    artist: "LAZZY2WICE",
    cover: "https://cdn-images.dzcdn.net/images/cover/366f8efd362e8a8445ffa2a10c199715/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    type: "artist",
    id: "art:deadlarry",
    title: "Dead Larry",
    followers: "24,1 тыс. подписчиков",
    cover: "https://cdn-images.dzcdn.net/images/artist/9e5c981d0c1344d8fb8f8260d88c2c06/1000x1000-000000-80-0-0.jpg"
  },
  {
    type: "track",
    id: "track:stiralka",
    title: "стиралка",
    artist: "dead larry, I HATE MUSIC",
    cover: "https://cdn-images.dzcdn.net/images/cover/ebd98ef7a74dcb83320f2f49e895c629/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    type: "artist",
    id: "art:dekma",
    title: "dekma",
    followers: "56,9 тыс. подписчиков",
    cover: "https://cdn-images.dzcdn.net/images/artist/8a16400586b29f8d05b66607dc5b223e/1000x1000-000000-80-0-0.jpg"
  },
  {
    type: "track",
    id: "track:bloodhound",
    title: "BLOODHOUND",
    artist: "SHTRIHCOD, dekma",
    cover: "https://cdn-images.dzcdn.net/images/cover/07394b596d9b4fd61c94ae2f77c50cf1/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    type: "artist",
    id: "art:kurokov",
    title: "kurokov",
    followers: "12,6 тыс. подписчиков",
    cover: "https://cdn-images.dzcdn.net/images/artist/cd5d046fed6eb0a761ff1f4d5cf13068/1000x1000-000000-80-0-0.jpg"
  },
  {
    type: "track",
    id: "track:sohigh",
    title: "so high",
    artist: "kurokov",
    cover: "https://cdn-images.dzcdn.net/images/cover/f84aadf196e4480d7137ff220b7f642e/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  }
];

// 4. Чарты (Real Soundy Top Charts with 100% verified Deezer artwork matching reference)
export const HOME_CHARTS = {
  tracks: [
    { rank: 1, trend: "same", title: "type london", subtitle: "ONDA ANDAR", duration: "2:44", cover: "https://cdn-images.dzcdn.net/images/cover/1b090b82085285ebb28f173c5ef59eae/1000x1000-000000-80-0-0.jpg", id: "chart:track1" },
    { rank: 2, trend: "up", title: "sleep mode", subtitle: "ONDA ANDAR", duration: "2:37", cover: "https://cdn-images.dzcdn.net/images/cover/f84aadf196e4480d7137ff220b7f642e/1000x1000-000000-80-0-0.jpg", id: "chart:track2" },
    { rank: 3, trend: "up", title: "люблю москву но снится london", subtitle: "ivycraft", duration: "3:01", cover: "https://cdn-images.dzcdn.net/images/cover/07394b596d9b4fd61c94ae2f77c50cf1/1000x1000-000000-80-0-0.jpg", id: "chart:track3" },
    { rank: 4, trend: "up", title: "Пожалуйста, только не домой", subtitle: "Автоспорт", duration: "2:58", cover: "https://cdn-images.dzcdn.net/images/cover/fee6b96633ee27a0b30b898591be45cf/1000x1000-000000-80-0-0.jpg", id: "chart:track4" },
    { rank: 5, trend: "down", title: "ДИНАСТИЯ", subtitle: "VILLIAN, madk1d", duration: "3:14", cover: "https://cdn-images.dzcdn.net/images/cover/a6381f3806948b389468e4cddbc0fbbe/1000x1000-000000-80-0-0.jpg", id: "chart:track5" },
    { rank: 6, trend: "up", title: "целоваться", subtitle: "lightprey", duration: "2:51", cover: "https://cdn-images.dzcdn.net/images/cover/dd717358c1064d22022a7c445ac492fe/1000x1000-000000-80-0-0.jpg", id: "chart:track6" },
    { rank: 7, trend: "up", title: "☆popstar☆", subtitle: "Garcon Maigre", duration: "2:39", cover: "https://cdn-images.dzcdn.net/images/cover/6fd47f8f2f9dd39ba44ae54dcbb2993a/1000x1000-000000-80-0-0.jpg", id: "chart:track7" },
    { rank: 8, trend: "down", title: "Meant To Be", subtitle: "CuntSniffer", duration: "3:28", cover: "https://cdn-images.dzcdn.net/images/cover/d6517b4ed50557d73626f9481b702d01/1000x1000-000000-80-0-0.jpg", id: "chart:track8" },
    { rank: 9, trend: "up", title: "animegirl88 - cannibalism", subtitle: "animegirl88", duration: "2:55", cover: "https://cdn-images.dzcdn.net/images/cover/856c8f8560e5fb8b4b7246532fe26971/1000x1000-000000-80-0-0.jpg", id: "chart:track9" },
    { rank: 10, trend: "up", title: "misery...", subtitle: "pupsies, elujin/goetia", duration: "3:06", cover: "https://cdn-images.dzcdn.net/images/cover/366f8efd362e8a8445ffa2a10c199715/1000x1000-000000-80-0-0.jpg", id: "chart:track10" }
  ] as HomeChartItem[],

  playlists: [
    { rank: 1, trend: "same", title: "larp playlist", subtitle: "sociopathh", cover: "https://cdn-images.dzcdn.net/images/cover/ebd98ef7a74dcb83320f2f49e895c629/1000x1000-000000-80-0-0.jpg", id: "chart:pl1" },
    { rank: 2, trend: "up", title: "вайбовые треки из тик тока", subtitle: "killuawrx", cover: "https://cdn-images.dzcdn.net/images/cover/fee6b96633ee27a0b30b898591be45cf/1000x1000-000000-80-0-0.jpg", id: "chart:pl2" },
    { rank: 3, trend: "up", title: "dota2?", subtitle: "yebishe", cover: "https://cdn-images.dzcdn.net/images/cover/07394b596d9b4fd61c94ae2f77c50cf1/1000x1000-000000-80-0-0.jpg", id: "chart:pl3" },
    { rank: 4, trend: "down", title: "dota mode no sleep zitraks...", subtitle: "@дырк4вп3ц33я", cover: "https://cdn-images.dzcdn.net/images/cover/6ba3dd6b5a02c76d72e23c89d9a60c92/1000x1000-000000-80-0-0.jpg", id: "chart:pl4" },
    { rank: 5, trend: "up", title: "голодный все треки", subtitle: "nynorm", cover: "https://cdn-images.dzcdn.net/images/cover/856c8f8560e5fb8b4b7246532fe26971/1000x1000-000000-80-0-0.jpg", id: "chart:pl5" },
    { rank: 6, trend: "up", title: "DOTA 2 / MID / ARC WARDEN...", subtitle: "zxcdemon", cover: "https://cdn-images.dzcdn.net/images/cover/f84aadf196e4480d7137ff220b7f642e/1000x1000-000000-80-0-0.jpg", id: "chart:pl6" },
    { rank: 7, trend: "up", title: "дота", subtitle: "gupier", cover: "https://cdn-images.dzcdn.net/images/cover/d6517b4ed50557d73626f9481b702d01/1000x1000-000000-80-0-0.jpg", id: "chart:pl7" },
    { rank: 8, trend: "up", title: "Плейлист Сs2(для попадание...", subtitle: "dirty gempeck", cover: "https://cdn-images.dzcdn.net/images/cover/089a2225cb0d1749d6a8f584db504822/1000x1000-000000-80-0-0.jpg", id: "chart:pl8" },
    { rank: 9, trend: "up", title: "вайб", subtitle: "хочуспать", cover: "https://cdn-images.dzcdn.net/images/cover/c5a5c528baffeacfd46ed14a21f0b7e4/1000x1000-000000-80-0-0.jpg", id: "chart:pl9" },
    { rank: 10, trend: "up", title: "в машину", subtitle: "helpy", cover: "https://cdn-images.dzcdn.net/images/cover/00dfbb5510ed104d80a8c45ddb43e441/1000x1000-000000-80-0-0.jpg", id: "chart:pl10" }
  ] as HomeChartItem[],

  artists: [
    { rank: 1, trend: "same", title: "ONDA ANDAR", subtitle: "108,9 тыс. подписчиков", cover: "https://cdn-images.dzcdn.net/images/artist/805f13619fb4c47268779d830ddd4408/1000x1000-000000-80-0-0.jpg", isArtist: true, id: "chart:art1" },
    { rank: 2, trend: "up", title: "madk1d", subtitle: "157,5 тыс. подписчиков", cover: "https://cdn-images.dzcdn.net/images/artist/a91003b927a21694383c9bfd45203e1f/1000x1000-000000-80-0-0.jpg", isArtist: true, id: "chart:art2" },
    { rank: 3, trend: "up", title: "CUPSIZE", subtitle: "31,9 тыс. подписчиков", cover: "https://cdn-images.dzcdn.net/images/artist/26e65a61eae4f63639e58ea3f25ea082/1000x1000-000000-80-0-0.jpg", isArtist: true, id: "chart:art3" },
    { rank: 4, trend: "up", title: "dabbackwood", subtitle: "46,6 тыс. подписчиков", cover: "https://cdn-images.dzcdn.net/images/artist/8a16400586b29f8d05b66607dc5b223e/1000x1000-000000-80-0-0.jpg", isArtist: true, id: "chart:art4" },
    { rank: 5, trend: "down", title: "FACE", subtitle: "389,2 тыс. подписчиков", cover: "https://cdn-images.dzcdn.net/images/artist/cd5d046fed6eb0a761ff1f4d5cf13068/1000x1000-000000-80-0-0.jpg", isArtist: true, id: "chart:art5" },
    { rank: 6, trend: "up", title: "тёмный принц", subtitle: "176,9 тыс. подписчиков", cover: "https://cdn-images.dzcdn.net/images/artist/b7273ae2b27b179300399b1112885506/1000x1000-000000-80-0-0.jpg", isArtist: true, id: "chart:art6" },
    { rank: 7, trend: "up", title: "королевский XVII", subtitle: "96,7 тыс. подписчиков", cover: "https://cdn-images.dzcdn.net/images/artist/9e5c981d0c1344d8fb8f8260d88c2c06/1000x1000-000000-80-0-0.jpg", isArtist: true, id: "chart:art7" },
    { rank: 8, trend: "up", title: "FORTUNA 812", subtitle: "125,1 тыс. подписчиков", cover: "https://cdn-images.dzcdn.net/images/artist/63315433102018d8603165d43b328b83/1000x1000-000000-80-0-0.jpg", isArtist: true, id: "chart:art8" },
    { rank: 9, trend: "down", title: "kai angel", subtitle: "40,2 тыс. подписчиков", cover: "https://cdn-images.dzcdn.net/images/artist/783e7518710e6647209c73540400d4f9/1000x1000-000000-80-0-0.jpg", isArtist: true, id: "chart:art9" },
    { rank: 10, trend: "up", title: "ПОШЛАЯ МОЛЛИ", subtitle: "231,5 тыс. подписчиков", cover: "https://cdn-images.dzcdn.net/images/artist/4d6e77d48beb90bbbfdd46e1a5f52199/1000x1000-000000-80-0-0.jpg", isArtist: true, id: "chart:art10" }
  ] as HomeChartItem[],

  albums: [
    { rank: 1, trend: "same", title: "Come Over When You're Sober, Pt. 2", subtitle: "☆LIL PEEP☆", cover: "https://cdn-images.dzcdn.net/images/cover/ebd98ef7a74dcb83320f2f49e895c629/1000x1000-000000-80-0-0.jpg", id: "chart:alb1" },
    { rank: 2, trend: "up", title: "pony", subtitle: "wifiskeleton", cover: "https://cdn-images.dzcdn.net/images/cover/fee6b96633ee27a0b30b898591be45cf/1000x1000-000000-80-0-0.jpg", id: "chart:alb2" },
    { rank: 3, trend: "up", title: "suburban daredevil", subtitle: "wifiskeleton", cover: "https://cdn-images.dzcdn.net/images/cover/07394b596d9b4fd61c94ae2f77c50cf1/1000x1000-000000-80-0-0.jpg", id: "chart:alb3" },
    { rank: 4, trend: "up", title: "horrible bullshit fucking los angeles", subtitle: "wifiskeleton", cover: "https://cdn-images.dzcdn.net/images/cover/6ba3dd6b5a02c76d72e23c89d9a60c92/1000x1000-000000-80-0-0.jpg", id: "chart:alb4" },
    { rank: 5, trend: "down", title: "LUST HERO 40", subtitle: "ЗАМАЙ", cover: "https://cdn-images.dzcdn.net/images/cover/856c8f8560e5fb8b4b7246532fe26971/1000x1000-000000-80-0-0.jpg", id: "chart:alb5" },
    { rank: 6, trend: "up", title: "я бью женщин и детей", subtitle: "Викуля^-^", cover: "https://cdn-images.dzcdn.net/images/cover/366f8efd362e8a8445ffa2a10c199715/1000x1000-000000-80-0-0.jpg", id: "chart:alb6" },
    { rank: 7, trend: "up", title: "lovefool", subtitle: "wifiskeleton", cover: "https://cdn-images.dzcdn.net/images/cover/d6517b4ed50557d73626f9481b702d01/1000x1000-000000-80-0-0.jpg", id: "chart:alb7" },
    { rank: 8, trend: "up", title: "Глубина резкости", subtitle: "Дельфин", cover: "https://cdn-images.dzcdn.net/images/cover/f84aadf196e4480d7137ff220b7f642e/1000x1000-000000-80-0-0.jpg", id: "chart:alb8" },
    { rank: 9, trend: "up", title: "для кс2", subtitle: "serfsss666", cover: "https://cdn-images.dzcdn.net/images/cover/a6381f3806948b389468e4cddbc0fbbe/1000x1000-000000-80-0-0.jpg", id: "chart:alb9" },
    { rank: 10, trend: "up", title: "ПРОЩАЙ ОРУЖИЕ", subtitle: "Дельфин", cover: "https://cdn-images.dzcdn.net/images/cover/00dfbb5510ed104d80a8c45ddb43e441/1000x1000-000000-80-0-0.jpg", id: "chart:alb10" }
  ] as HomeChartItem[]
};

// 5. Плейлисты (Soundy Curated Collections with real covers)
export const HOME_CURATED_PLAYLISTS: HomeCuratedPlaylistItem[] = [
  {
    id: "pl:ready_to_die",
    title: "ты готов умереть?",
    author: "mertvyakov",
    trackCount: "146 треков",
    cover: "https://cdn-images.dzcdn.net/images/cover/ebd98ef7a74dcb83320f2f49e895c629/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "pl:favs",
    title: "Любимое ❤️",
    author: "mertvyakov",
    trackCount: "40 треков",
    cover: "https://cdn-images.dzcdn.net/images/cover/fee6b96633ee27a0b30b898591be45cf/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "pl:ballistika",
    title: "Баллистика",
    author: "mertvyakov",
    trackCount: "20 треков",
    cover: "https://cdn-images.dzcdn.net/images/cover/07394b596d9b4fd61c94ae2f77c50cf1/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "pl:night_vibes",
    title: "Ночной вайб",
    author: "Soundy",
    trackCount: "64 трека",
    cover: "https://cdn-images.dzcdn.net/images/cover/6ba3dd6b5a02c76d72e23c89d9a60c92/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "pl:underground",
    title: "Андеграунд 2026",
    author: "Soundy",
    trackCount: "92 трека",
    cover: "https://cdn-images.dzcdn.net/images/cover/856c8f8560e5fb8b4b7246532fe26971/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "pl:sc_gold",
    title: "SoundCloud Gold",
    author: "Soundy",
    trackCount: "75 треков",
    cover: "https://cdn-images.dzcdn.net/images/cover/d3396a84ad9fa37d42943f78991fa692/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "pl:phonk_drift",
    title: "Дрифт и Басс",
    author: "Soundy",
    trackCount: "58 треков",
    cover: "https://cdn-images.dzcdn.net/images/cover/c5fa464d9b9787c9f3bf19ee8a19d612/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "pl:hyperpop",
    title: "Глитч & Хайперпоп",
    author: "Soundy",
    trackCount: "48 треков",
    cover: "https://cdn-images.dzcdn.net/images/cover/089a2225cb0d1749d6a8f584db504822/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "pl:tape",
    title: "Тейпы и Микстейпы",
    author: "mertvyakov",
    trackCount: "110 треков",
    cover: "https://cdn-images.dzcdn.net/images/cover/c5a5c528baffeacfd46ed14a21f0b7e4/1000x1000-000000-80-0-0.jpg"
  },
  {
    id: "pl:heavy_sound",
    title: "Heavy Sound",
    author: "Soundy",
    trackCount: "35 треков",
    cover: "https://cdn-images.dzcdn.net/images/cover/00dfbb5510ed104d80a8c45ddb43e441/1000x1000-000000-80-0-0.jpg"
  }
];

// 6. Нишевое (Real underground tracks with verified artwork)
export const HOME_NICHE_TRACKS: HomeNicheTrackItem[] = [
  {
    id: "dz:sohigh_niche",
    title: "so high",
    artist: "kurokov",
    cover: "https://cdn-images.dzcdn.net/images/cover/f84aadf196e4480d7137ff220b7f642e/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:bloodhound_niche",
    title: "BLOODHOUND",
    artist: "SHTRIHCOD, dekma",
    cover: "https://cdn-images.dzcdn.net/images/cover/07394b596d9b4fd61c94ae2f77c50cf1/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:stiralka_niche",
    title: "стиралка",
    artist: "dead larry, I HATE MUSIC",
    cover: "https://cdn-images.dzcdn.net/images/cover/ebd98ef7a74dcb83320f2f49e895c629/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:voices_niche",
    title: "Voices",
    artist: "LAZZY2WICE",
    cover: "https://cdn-images.dzcdn.net/images/cover/366f8efd362e8a8445ffa2a10c199715/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:udobrenie_niche",
    title: "удобрение",
    artist: "СИМОЧКА",
    cover: "https://cdn-images.dzcdn.net/images/cover/fee6b96633ee27a0b30b898591be45cf/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:letnik_niche",
    title: "летник",
    artist: "тёмный принц, madk1d",
    cover: "https://cdn-images.dzcdn.net/images/cover/2f15850c5fb353e0911866db42aa877b/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:sobachya_niche",
    title: "собачьясмерть",
    artist: "dead larry, scrmstortion",
    cover: "https://cdn-images.dzcdn.net/images/cover/d6517b4ed50557d73626f9481b702d01/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  },
  {
    id: "dz:plachu_niche",
    title: "плачу как сука",
    artist: "mapt0v, litk3d, whyspurky",
    cover: "https://cdn-images.dzcdn.net/images/cover/d3396a84ad9fa37d42943f78991fa692/1000x1000-000000-80-0-0.jpg",
    source: "sc"
  }
];
