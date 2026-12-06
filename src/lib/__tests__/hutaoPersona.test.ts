import { describe, expect, it } from 'vitest';
import {
  detectRequestedGesture,
  generateInstantHuTaoReply,
  parseEmotionAndCleanText,
} from '../hutaoPersona';

describe('parseEmotionAndCleanText — emotion tag handling', () => {
  it('strips a leading tag and reports the matching emotion', () => {
    const result = parseEmotionAndCleanText('[playful] Yahoo~! You found me!');

    expect(result.cleanText).toBe('Yahoo~! You found me!');
    expect(result.emotion).toBe('playful');
  });

  it.each([
    ['[happy] Yay!', 'happy'],
    ['[playful] Hehe~', 'playful'],
    ['[surprised] Whoa!', 'surprised'],
    ['[angry] Hmph!', 'angry'],
    ['[sad] Oh...', 'sad'],
    ['[neutral] Mm.', 'neutral'],
  ] as const)('maps %s to the %s emotion', (raw, expected) => {
    expect(parseEmotionAndCleanText(raw).emotion).toBe(expected);
  });

  it.each([
    ['[joy] Yay!', 'happy'],
    ['[fun] Hehe~', 'playful'],
    ['[sorrow] Oh...', 'sad'],
  ] as const)('accepts the legacy alias %s as %s', (raw, expected) => {
    expect(parseEmotionAndCleanText(raw).emotion).toBe(expected);
  });

  it('removes the tag text itself from the chat bubble', () => {
    const result = parseEmotionAndCleanText('[happy] Welcome to the parlor!');

    expect(result.cleanText).not.toContain('happy');
    expect(result.cleanText).not.toContain('[');
  });

  it('is case-insensitive about the tag', () => {
    expect(parseEmotionAndCleanText('[PLAYFUL] Hehe~').emotion).toBe('playful');
    expect(parseEmotionAndCleanText('[Happy] Yay!').cleanText).toBe('Yay!');
  });

  it('tolerates leading whitespace and trailing space inside the tag', () => {
    const result = parseEmotionAndCleanText('   [playful]    Oya?');

    expect(result.emotion).toBe('playful');
    expect(result.cleanText).toBe('Oya?');
  });

  it('ignores an unknown tag and infers emotion from the words', () => {
    const result = parseEmotionAndCleanText('[confused] Boo! A little ghost prank for you!');

    expect(result.emotion).toBe('playful');
    // An unsupported tag is not consumed as an emotion, but it must not break parsing.
    expect(result.cleanText.length).toBeGreaterThan(0);
  });

  it('ignores a malformed tag that is never closed', () => {
    const result = parseEmotionAndCleanText('[happy Yahoo~! Welcome!');

    expect(['playful', 'happy']).toContain(result.emotion);
    expect(result.cleanText).toContain('Yahoo~!');
  });

  it('infers emotion from content when there is no tag at all', () => {
    expect(parseEmotionAndCleanText('I am so sad and lonely tonight.').emotion).toBe('sad');
    expect(parseEmotionAndCleanText('Ha! A coupon for one free coffin!').emotion).toBe('playful');
  });

  it('returns safe defaults for an empty response', () => {
    const result = parseEmotionAndCleanText('');

    expect(result.cleanText).toBe('');
    expect(result.emotion).toBe('playful');
    expect(result.gesture).toBe('idle');
  });

  it('returns safe defaults for whitespace-only input', () => {
    const result = parseEmotionAndCleanText('   \n\t  ');

    expect(result.cleanText.trim()).toBe('');
  });
});

describe('parseEmotionAndCleanText — gesture derivation', () => {
  it('derives a wave for a greeting', () => {
    expect(parseEmotionAndCleanText('[happy] Hello there!').gesture).toBe('wave');
  });

  it('derives a spooky pose for ghost talk', () => {
    expect(parseEmotionAndCleanText('[playful] Boo! A spirit is here!').gesture).toBe('spooky');
  });

  it('derives a think pose for a riddle', () => {
    expect(parseEmotionAndCleanText('[neutral] Hmm, let me think about this riddle.').gesture).toBe(
      'think'
    );
  });

  it('never returns an invalid gesture', () => {
    const valid = new Set([
      'idle',
      'wave',
      'nod',
      'spooky',
      'bow',
      'think',
      'jump',
      'twirl',
      'dance',
      'shrug',
      'cheer',
      'bashful',
      'catwalk',
      'walk',
      'wave-dance',
      'samba',
    ]);

    for (const raw of ['', '[happy]', 'xyz', '[sad] I miss her']) {
      expect(valid.has(parseEmotionAndCleanText(raw).gesture)).toBe(true);
    }
  });
});

describe('detectRequestedGesture — explicit performance requests', () => {
  it.each([
    ['Do your wave dance for me!', 'wave-dance'],
    ['Show me an arm wave.', 'wave-dance'],
    ['Do a samba!', 'samba'],
    ['Give me a latin dance!', 'samba'],
    ['Do your catwalk, Director.', 'catwalk'],
    ['Show me a runway walk.', 'catwalk'],
    ['Do a cheer for me!', 'cheer'],
    ['Let us celebrate!', 'cheer'],
    ['Take a little walk with me.', 'walk'],
    ['Walk in place for me.', 'walk'],
    ['Show me your bashful pose.', 'bashful'],
  ] as const)('detects "%s" as %s', (input, expected) => {
    expect(detectRequestedGesture(input)).toBe(expected);
  });

  it('is case-insensitive', () => {
    expect(detectRequestedGesture('DO YOUR SAMBA!')).toBe('samba');
  });

  it.each([
    ['What is the weather like?', 'no gesture words'],
    ['Tell me about Zhongli.', 'lore, not performance'],
    ['Do you know any poems?', 'text request'],
    ['I like to walk to work every day.', 'walk is not requested'],
    ['The samba is a Brazilian dance style.', 'talking about, not asking for'],
    ['How do I cheer someone up?', 'asking for advice, not a performance'],
  ] as const)('returns null for "%s" (%s)', (input, _reason) => {
    expect(_reason.length).toBeGreaterThan(0);
    expect(detectRequestedGesture(input)).toBeNull();
  });
});

/**
 * Regression guard for the known bug: a hurting user is not a request for the
 * "cheer" animation, even though the phrase "cheer me up" appears in both.
 */
describe('detectRequestedGesture — emotional support is not a performance (Bug A)', () => {
  it.each([
    "cheer me up, I'm exhausted",
    "I'm exhausted today. Can you cheer me up?",
    'Cheer me up please, I feel awful.',
    'I am so lonely, cheer me up?',
    "I'm stressed and sad, cheer me up",
  ])('does not turn "%s" into the cheer animation', (input) => {
    expect(detectRequestedGesture(input)).not.toBe('cheer');
  });

  it('still allows an explicit request to celebrate', () => {
    expect(detectRequestedGesture('We won! Do a cheer for me!')).toBe('cheer');
  });
});

describe('generateInstantHuTaoReply — offline persona', () => {
  it('answers a greeting with a playable gesture', () => {
    const reply = generateInstantHuTaoReply('Hello Hu Tao!');

    expect(reply.text.length).toBeGreaterThan(0);
    expect(reply.gesture).toBe('wave');
    expect(['playful', 'happy']).toContain(reply.emotion);
  });

  it('does not play the cheer animation for a hurting user (Bug A)', () => {
    const reply = generateInstantHuTaoReply("cheer me up, I'm exhausted");

    expect(reply.gesture).not.toBe('cheer');
    expect(reply.emotion).toBe('sad');
  });

  it('still performs on an explicit request', () => {
    expect(generateInstantHuTaoReply('Do your samba!').gesture).toBe('samba');
    expect(generateInstantHuTaoReply('Do your wave dance!').gesture).toBe('wave-dance');
  });

  it('is deterministic for the same input', () => {
    const a = generateInstantHuTaoReply('Tell me a spooky joke');
    const b = generateInstantHuTaoReply('Tell me a spooky joke');

    expect(a).toEqual(b);
  });
});
