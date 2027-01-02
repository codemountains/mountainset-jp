const groups = {
  hokkaido: '01:北海道:hokkaido',
  tohoku: '02:青森県:aomori 03:岩手県:iwate 04:宮城県:miyagi 05:秋田県:akita 06:山形県:yamagata 07:福島県:fukushima',
  kanto:
    '08:茨城県:ibaraki 09:栃木県:tochigi 10:群馬県:gunma 11:埼玉県:saitama 12:千葉県:chiba 13:東京都:tokyo 14:神奈川県:kanagawa',
  chubu:
    '15:新潟県:niigata 16:富山県:toyama 17:石川県:ishikawa 18:福井県:fukui 19:山梨県:yamanashi 20:長野県:nagano 21:岐阜県:gifu 22:静岡県:shizuoka 23:愛知県:aichi',
  kinki:
    '24:三重県:mie 25:滋賀県:shiga 26:京都府:kyoto 27:大阪府:osaka 28:兵庫県:hyogo 29:奈良県:nara 30:和歌山県:wakayama',
  chugoku: '31:鳥取県:tottori 32:島根県:shimane 33:岡山県:okayama 34:広島県:hiroshima 35:山口県:yamaguchi',
  shikoku: '36:徳島県:tokushima 37:香川県:kagawa 38:愛媛県:ehime 39:高知県:kochi',
  kyushu:
    '40:福岡県:fukuoka 41:佐賀県:saga 42:長崎県:nagasaki 43:熊本県:kumamoto 44:大分県:oita 45:宮崎県:miyazaki 46:鹿児島県:kagoshima 47:沖縄県:okinawa',
};

export const prefectures = new Map<string, { id: string; code: string; region: string }>();
for (const [region, group] of Object.entries(groups)) {
  for (const pair of group.split(' ')) {
    const [code, name, id] = pair.split(':');
    prefectures.set(name, { id, code, region });
  }
}
