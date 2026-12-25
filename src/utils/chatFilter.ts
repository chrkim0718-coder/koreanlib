const PROFANITY_PATTERNS: RegExp[] = [
  /시\s*발|씨\s*발|씨\s*팔|시\s*팔|ㅅ\s*ㅂ|ㅆ\s*ㅂ/i,
  /병\s*신|ㅂ\s*ㅅ|지\s*랄|ㅈ\s*ㄹ|개\s*새\s*끼|새\s*끼/i,
  /존\s*나|ㅈ\s*ㄴ|미\s*친\s*놈|미\s*친\s*년|썅|쌍\s*놈|쌍\s*년/i,
  /꺼\s*져|닥\s*쳐|엿\s*먹|느\s*금\s*마|애\s*미|애\s*비/i,
  /\bfuck\b|\bshit\b|\bbitch\b|\basshole\b|\bbastard\b/i,
];

const REPEATED_CHAR_PATTERN = /(.)\1{7,}/;

export function validateGuestbookMessage(
  raw: string,
  lastSentMessage?: string
): { ok: true; text: string } | { ok: false; reason: string } {
  const text = raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80);
  if (!text) {
    return { ok: false, reason: '메시지를 입력해 주세요.' };
  }
  if (PROFANITY_PATTERNS.some((re) => re.test(text))) {
    return {
      ok: false,
      reason: '조용한 독서 공간에 어울리지 않는 표현은 등록할 수 없습니다.',
    };
  }
  if (REPEATED_CHAR_PATTERN.test(text)) {
    return {
      ok: false,
      reason: '같은 글자를 반복하는 도배성 메시지는 등록할 수 없습니다.',
    };
  }
  if (lastSentMessage && text === lastSentMessage) {
    return {
      ok: false,
      reason: '같은 내용을 연속으로 남길 수 없습니다.',
    };
  }
  return { ok: true, text };
}
