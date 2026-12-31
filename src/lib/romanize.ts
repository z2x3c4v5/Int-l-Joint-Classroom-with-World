/** Korean names for people who can't read Hangul: 민수 → Minsu, 김민수 → Kim Minsu. */
const FIRST = 'g kk n d tt r m b pp s ss _ j jj ch k t p h'.split(' ');
const MIDDLE = 'a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i'.split(' ');
const LAST = '_ k k k n n n t l k m l l l p l m p p t t ng t t k t p t'.split(' ');

/** Family names the way most people spell them. */
const FAMILY: Record<string, string> = Object.fromEntries(
  ('김Kim 이Lee 박Park 최Choi 정Jung 강Kang 조Cho 윤Yoon 장Jang 임Lim 한Han 오Oh 서Seo 신Shin 권Kwon 황Hwang 안Ahn 송Song 류Ryu 유Yoo 전Jeon 홍Hong 고Ko 문Moon 양Yang 손Son 배Bae 백Baek 허Heo 남Nam 심Shim 노Noh 하Ha 곽Kwak 성Sung 차Cha 주Joo 우Woo 구Koo 민Min 나Na 진Jin 지Ji 엄Um 채Chae 원Won 천Cheon 방Bang 공Kong 현Hyun 함Ham 변Byun 염Yeom 여Yeo 추Choo 도Do 석Seok 선Sun 설Seol 마Ma 길Gil 표Pyo 명Myung 기Ki 반Ban 왕Wang 옥Ok 맹Maeng 모Mo 탁Tak 국Kook')
    .split(' ').map((x) => [x[0], x.slice(1)]),
);

function syllable(c: string): string {
  const n = c.charCodeAt(0) - 0xac00;
  return (FIRST[Math.floor(n / 588)] + MIDDLE[Math.floor((n % 588) / 28)] + LAST[n % 28]).replace(/_/g, '');
}
const word = (s: string) => {
  const r = [...s].map(syllable).join('');
  return r[0].toUpperCase() + r.slice(1);
};

/** Anything that is not Hangul stays as it is. Three syllables starting with a family name are read as a full name. */
export function romanize(name: string): string {
  return name.replace(/[가-힣]+/g, (s) => (s.length === 3 && FAMILY[s[0]] ? `${FAMILY[s[0]]} ${word(s.slice(1))}` : word(s)));
}
