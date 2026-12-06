import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  detectRequestedGesture,
  hasEmotionalDistress,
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

  it.each([
    ['Whoa, wait what happened?!', 'surprised'],
    ['Hmph, that was rude of you', 'angry'],
  ] as const)('infers %s from "%s" when no tag is present', (raw, expected) => {
    expect(parseEmotionAndCleanText(raw).emotion).toBe(expected);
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

  it.each([
    ['[happy] Thank you, what an honor', 'bow'],
    ['[happy] Welcome to the parlor', 'wave'],
    ['[happy] Hooray, let us jump and get excited', 'jump'],
    ['[playful] Oops, who knows where my mora went', 'shrug'],
    ['[neutral] Hmm, let me think about this riddle', 'think'],
    ['[playful] Your outfit and dress are lovely', 'twirl'],
    ['[happy] Boo, a funeral coffin spirit', 'spooky'],
    ['[happy] Yay, that was awesome', 'jump'],
  ] as const)('derives %s from "%s"', (raw, expected) => {
    expect(parseEmotionAndCleanText(raw).gesture).toBe(expected);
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

/**
 * Full branch coverage for the offline persona.
 *
 * `generateInstantHuTaoReply` is an ordered chain: gesture requests are checked first,
 * then keyword categories, then a generic fallback. Each test below pins one branch by
 * asserting the concrete text, emotion and gesture it returns — not merely "something".
 */
describe('generateInstantHuTaoReply — gesture requests win over keywords', () => {
  it.each([
    ['Do your wave dance!', 'wave-dance', 'happy'],
    ['Show me an arm wave.', 'wave-dance', 'happy'],
    ['Do your samba!', 'samba', 'happy'],
    ['I want the latin dance', 'samba', 'happy'],
    ['Show me your bashful pose', 'bashful', 'playful'],
    ['Do your catwalk', 'catwalk', 'playful'],
    ['Take a little walk with me', 'walk', 'happy'],
    ['Do a cheer for the crowd', 'cheer', 'happy'],
  ] as const)('"%s" answers as %s/%s', (input, gesture, emotion) => {
    const reply = generateInstantHuTaoReply(input);

    expect(reply.gesture).toBe(gesture);
    expect(reply.emotion).toBe(emotion);
    expect(reply.text.length).toBeGreaterThan(20);
  });

  it('gives each gesture its own line rather than one shared reply', () => {
    const texts = new Set(
      ['samba', 'bashful', 'catwalk', 'walk', 'cheer', 'wave dance'].map(
        (g) => generateInstantHuTaoReply(`Do your ${g}`).text
      )
    );

    expect(texts.size).toBe(6);
  });
});

describe('generateInstantHuTaoReply — greeting branch', () => {
  it.each(['Hi there!', 'Hello Hu Tao!', 'hey', 'yo', 'Good morning, Hu Tao!', 'sup'])(
    '"%s" greets with a wave',
    (input) => {
      const reply = generateInstantHuTaoReply(input);

      expect(reply.gesture).toBe('wave');
      expect(reply.emotion).toBe('playful');
      expect(reply.text).toContain('Wangsheng Funeral Parlor');
      expect(reply.text).toContain('Hu Tao');
    }
  );
});

describe('generateInstantHuTaoReply — self-introduction branch', () => {
  it.each(['Who are you?', 'Please introduce yourself', "What's your name?", 'tell me about yourself'])(
    '"%s" introduces herself with a bow',
    (input) => {
      const reply = generateInstantHuTaoReply(input);

      expect(reply.gesture).toBe('bow');
      expect(reply.emotion).toBe('happy');
      expect(reply.text).toContain('77th Director');
      expect(reply.text).toContain('poet laureate');
    }
  );
});

describe('generateInstantHuTaoReply — poem branch', () => {
  it('recites a four-line verse for a poem request', () => {
    const reply = generateInstantHuTaoReply('Recite a poem for me');

    expect(reply.emotion).toBe('happy');
    expect(reply.gesture).toBe('spooky');
    // The verse is quoted, so it spans multiple lines.
    expect(reply.text.split('\n').length).toBeGreaterThan(3);
    expect(reply.text).toContain('plum-blossom');
  });

  it.each(['write a rhyme', 'sing me a song', 'do the hilichurl thing'])(
    '"%s" still reaches the verse branch',
    (input) => {
      expect(generateInstantHuTaoReply(input).gesture).toBe('spooky');
    }
  );
});

describe('generateInstantHuTaoReply — Liyue character branches', () => {
  it('teases Zhongli about his wallet', () => {
    const reply = generateInstantHuTaoReply('Tell me about Zhongli');

    expect(reply.emotion).toBe('surprised');
    expect(reply.gesture).toBe('think');
    expect(reply.text).toContain('wallet');
  });

  it('answers a Morax question through the same branch', () => {
    expect(generateInstantHuTaoReply('Is Morax real?').text).toContain('consultant');
  });

  it('is fond of Qiqi', () => {
    const reply = generateInstantHuTaoReply('How is Qiqi doing?');

    expect(reply.emotion).toBe('playful');
    expect(reply.gesture).toBe('spooky');
    expect(reply.text).toContain('coconut milk');
  });

  it.each(['where is baizhu', 'bubu pharmacy hours'])('"%s" reaches the Qiqi branch', (input) => {
    expect(generateInstantHuTaoReply(input).text).toContain('Qiqi');
  });
});

describe('generateInstantHuTaoReply — playful branches', () => {
  it('dances on request', () => {
    const reply = generateInstantHuTaoReply('Do a silly dance');

    expect(reply.gesture).toBe('dance');
    expect(reply.emotion).toBe('happy');
    expect(reply.text).toContain('hilichurl');
  });

  it('twirls when asked about her hat', () => {
    const reply = generateInstantHuTaoReply('Spin around and show your hat');

    expect(reply.gesture).toBe('twirl');
    expect(reply.emotion).toBe('playful');
    expect(reply.text).toContain('plum blossoms');
  });

  it('plays a ghost prank', () => {
    const reply = generateInstantHuTaoReply('Boo! Are you a scary ghost?');

    expect(reply.gesture).toBe('spooky');
    expect(reply.emotion).toBe('playful');
    expect(reply.text).toContain('Boo Tao');
  });

  it('tells a joke', () => {
    const reply = generateInstantHuTaoReply('Tell me a joke');

    expect(reply.gesture).toBe('wave');
    expect(reply.emotion).toBe('happy');
    expect(reply.text).toContain('liars');
  });
});

describe('generateInstantHuTaoReply — care branch', () => {
  it.each([
    'I am so sad',
    'I feel tired today',
    'I am stressed about work',
    'I feel exhausted',
    'I am lonely tonight',
    'I had a bad day',
    'I feel anxious',
  ])('"%s" gets the gentle pep talk, not a joke', (input) => {
    const reply = generateInstantHuTaoReply(input);

    expect(reply.emotion).toBe('sad');
    expect(reply.gesture).toBe('nod');
    expect(reply.text).toContain('deep breath');
    expect(reply.text).not.toContain('coupon');
  });

  it('does not play the cheer animation for a hurting user', () => {
    const reply = generateInstantHuTaoReply("I'm exhausted. Can you cheer me up?");

    expect(reply.gesture).not.toBe('cheer');
    expect(reply.emotion).toBe('sad');
  });
});

describe('generateInstantHuTaoReply — date/time branch', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('answers "what time is it" with the pocket watch', () => {
    /**
     * Regression: this used to fall into the twirl branch, because the twirl pattern
     * matched "hat" inside the word "w-hat" (no word boundaries).
     */
    const reply = generateInstantHuTaoReply('What time is it?');

    expect(reply.gesture).toBe('think');
    expect(reply.emotion).toBe('happy');
    expect(reply.text).toContain('pocket watch');
  });

  it('answers a date question with the pocket watch', () => {
    expect(generateInstantHuTaoReply("What's the date today?").text).toContain('pocket watch');
  });

  it('reports a stable clock under fake timers', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T09:30:00'));

    const reply = generateInstantHuTaoReply('Current time please');

    expect(reply.text).toMatch(/\d{1,2}:\d{2}/);
    expect(reply.text).toContain('2026');
    expect(reply.text).toContain('pocket watch');
  });
});

describe('generateInstantHuTaoReply — generic fallback', () => {
  it('echoes an unsupported question and offers the Neural Brain', () => {
    const reply = generateInstantHuTaoReply('I like trains');

    expect(reply.emotion).toBe('playful');
    expect(reply.gesture).toBe('nod');
    expect(reply.text).toContain('I like trains');
    expect(reply.text).toContain('Neural Brain');
  });

  it('trims the echoed text', () => {
    expect(generateInstantHuTaoReply('   spaces around   ').text).toContain('"spaces around"');
  });

  it('still answers an empty message without throwing', () => {
    const reply = generateInstantHuTaoReply('');

    expect(reply.emotion).toBe('playful');
    expect(reply.text.length).toBeGreaterThan(20);
  });

  it('handles whitespace-only input the same way as empty input', () => {
    expect(generateInstantHuTaoReply('   ').text).toBe(generateInstantHuTaoReply('').text);
  });

  it('falls back for a lore question it has no dedicated branch for', () => {
    // The offline persona has no lore answer; intent routing (harness.ts) is what tags
    // such a message as lore. This pins the graceful fallback rather than inventing one.
    const reply = generateInstantHuTaoReply("Tell me about Hu Tao's lore");

    expect(reply.emotion).toBe('playful');
    expect(reply.text).toContain('Neural Brain');
  });
});

describe('generateInstantHuTaoReply — content safety', () => {
  const samples = [
    'Hello Hu Tao!',
    'Do your samba!',
    'Tell me about Zhongli',
    'I am sad',
    'What time is it?',
    'I like trains',
  ];

  it.each(samples)('"%s" never leaks an emotion tag into the visible text', (input) => {
    // The UI parses tags from *cloud* replies; offline replies must already be clean.
    expect(generateInstantHuTaoReply(input).text).not.toMatch(/^\s*\[/);
  });

  it.each(samples)('"%s" returns a valid emotion and gesture', (input) => {
    const reply = generateInstantHuTaoReply(input);

    expect(['neutral', 'happy', 'playful', 'surprised', 'angry', 'sad']).toContain(
      reply.emotion
    );
    expect(reply.gesture).not.toBe('idle');
  });

  it('is deterministic across repeated calls', () => {
    expect(generateInstantHuTaoReply('Tell me a joke')).toEqual(
      generateInstantHuTaoReply('Tell me a joke')
    );
  });
});

/**
 * Keyword regexes must not fire on a keyword that only appears *inside* a longer word.
 * ("hat" in "what" was the original case; these are the rest of the family.)
 *
 * Boundaries and explicit forms prevent unrelated matches while retaining supported variants.
 */
describe('generateInstantHuTaoReply — keywords inside other words do not trigger', () => {
  it.each([
    ['I am using a laptop', 'sing in "u-sing"'],
    ['I am processing the data', 'sing in "proce-ssing"'],
    ['Using my phone', 'sing in "u-sing"'],
  ])('"%s" does not start the dance reply (%s)', (input) => {
    const reply = generateInstantHuTaoReply(input);

    expect(reply.gesture).not.toBe('dance');
    expect(reply.text).not.toContain('hilichurl');
  });

  it.each([
    ['Recommend a good book', 'boo in "boo-k"'],
    ['That boost was great', 'boo in "boo-st"'],
    ['I booked a table', 'boo in "boo-ked"'],
  ])('"%s" does not trigger the ghost prank (%s)', (input) => {
    const reply = generateInstantHuTaoReply(input);

    expect(reply.gesture).not.toBe('spooky');
    expect(reply.text).not.toContain('Boo Tao');
  });

  it('does not read "saddle" as sadness', () => {
    const reply = generateInstantHuTaoReply('Saddle up the horse');

    expect(reply.emotion).not.toBe('sad');
    expect(reply.text).not.toContain('deep breath');
  });

  it('still recognises the real keywords in all their inflections', () => {
    // The fix must not cost us plurals or -ing forms.
    expect(generateInstantHuTaoReply('She dances all night').gesture).toBe('nod'); // A description is not a request to perform.
    expect(generateInstantHuTaoReply('Tell me a jokes').gesture).toBe('wave');
    expect(generateInstantHuTaoReply('I am singing').gesture).toBe('dance');
    expect(generateInstantHuTaoReply('The parlor ghosts are friendly').gesture).toBe('spooky');
    expect(generateInstantHuTaoReply('I am sadly out of mora').emotion).toBe('sad');
  });
});

/**
 * Positive cases for the four keyword groups the audit touched, so the fix cannot be
 * "satisfied" by simply disabling the branches.
 */
describe('generateInstantHuTaoReply — audited keyword groups still work', () => {
  it.each([
    ['What time is it?', 'time'],
    ["What's the date today?", 'date'],
    ['Tell me the time.', 'time'],
    ["What is today's date?", 'date'],
  ])('"%s" reads the pocket watch (%s)', (input) => {
    const reply = generateInstantHuTaoReply(input);

    expect(reply.gesture).toBe('think');
    expect(reply.text).toContain('pocket watch');
  });

  it.each([
    ['Update my notes.', 'update'],
    ['The file is dated yesterday.', 'dated'],
    ['I need an update.', 'update'],
  ])('"%s" does not read the pocket watch (%s)', (input) => {
    expect(generateInstantHuTaoReply(input).text).not.toContain('pocket watch');
  });

  it.each([
    ['Show me your hat.', 'hat'],
    ['Twirl around.', 'twirl'],
    ['Can you spin?', 'spin'],
    ['I like your outfit.', 'outfit'],
  ])('"%s" twirls (%s)', (input) => {
    expect(generateInstantHuTaoReply(input).gesture).toBe('twirl');
  });

  it.each([
    ['What do you think?', 'what'],
    ['Whatever happens, happens.', 'whatever'],
    ['I want to talk.', 'talk'],
  ])('"%s" does not twirl (%s)', (input) => {
    expect(generateInstantHuTaoReply(input).gesture).not.toBe('twirl');
  });

  it.each([
    ['Do your samba!', 'samba'],
    ["Let's dance!", 'dance'],
    ['Show me a dance.', 'dance'],
  ])('"%s" still performs (%s)', (input) => {
    const reply = generateInstantHuTaoReply(input);

    expect(['samba', 'dance', 'wave-dance']).toContain(reply.gesture);
  });

  it.each([
    ['Tell me a ghost story', 'ghost'],
    ['Boo!', 'boo'],
    ['Tell me a joke', 'joke'],
    ['That was funny', 'funny'],
  ])('"%s" still matches its group (%s)', (input) => {
    const reply = generateInstantHuTaoReply(input);

    expect(reply.text.length).toBeGreaterThan(20);
    expect(['spooky', 'wave', 'playful', 'happy']).toContain(reply.gesture);
  });
});

describe('additional regex audit cases', () => {
  it('does not mistake sambal for the samba performance', () => {
    expect(detectRequestedGesture('I enjoy spicy sambal with rice.')).toBeNull();
  });
  it('does not read the pocket watch for the phrase up to date', () => {
    expect(generateInstantHuTaoReply('The candidate is up to date.').text).not.toContain('pocket watch');
  });
  it('still reads the watch when a time question also contains up to date', () => {
    expect(generateInstantHuTaoReply('Is this up to date? What time is it?').text).toContain('pocket watch');
  });
  it('accepts a descriptive performance request', () => {
    expect(detectRequestedGesture('Please show me the lively samba style you like.')).toBe('samba');
  });
  it.each(['I watched a dance documentary.', 'I like spinning tops.', 'The spinning machine is broken.'])('does not detect a special performance request in %s', (text) => {
    expect(detectRequestedGesture(text)).toBeNull();
  });
});


describe('distress keyword boundaries', () => {
  it.each(['I feel sad', 'I am overwhelmed', 'I am burned out', 'I feel lonely', "I'm exhausted. Can you cheer me up?"])(
    'recognises genuine distress: %s', (text) => expect(hasEmotionalDistress(text)).toBe(true),
  );
  it.each(['Saddle up the horse', 'The morale is low', 'This is an interesting book'])(
    'does not mistake an unrelated word for distress: %s', (text) => expect(hasEmotionalDistress(text)).toBe(false),
  );
  it('does not turn a support request into a performance', () => {
    expect(detectRequestedGesture("I'm exhausted. Can you cheer me up?")).toBeNull();
  });
  it('retains the simple spin request', () => {
    expect(generateInstantHuTaoReply('Do a little spin.').gesture).toBe('twirl');
  });
});

describe('new movement request boundaries', () => {
  it.each(['Please do not shake your head.', 'Do not point over there.', 'Point of view is important.'])('does not turn %s into a movement', (text) => {
    expect(detectRequestedGesture(text)).toBeNull();
  });
  it.each([['Can you shake your head?', 'shake'], ['Please point over there.', 'point']] as const)('recognises %s', (text, gesture) => {
    expect(detectRequestedGesture(text)).toBe(gesture);
  });
});
