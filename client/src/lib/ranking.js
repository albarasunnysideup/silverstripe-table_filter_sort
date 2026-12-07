/**
 * Points-based ranking for keyword searches (the keywordRanking option).
 *
 * Every field of a row gets points for how well it matches the search, and the points are
 * multiplied by the weight of that field (e.g. a name counts more than a description):
 *
 * - the whole field is the search (a module called "ai" when searching "ai")  8
 * - a search word is a whole word in the field                                   3
 * - a search word starts a word ("map" in "maps")                                1.5
 * - a search word is only found inside another word ("ai" in "email")            0.25
 * - all words of a multi word search are found next to each other               +1.5
 *
 * Matches near the start of a field get up to 50% more. A search with several phrases
 * ("ai, chatgpt") scores as its best phrase. Ranking only orders rows, it never removes any.
 */

export const RANK_POINTS = {
    exact: 8,
    wholeWord: 3,
    wordStart: 1.5,
    inside: 0.25,
    phrase: 1.5,
};

/** how far into a field (in characters) a match still gets a "near the start" bonus */
const START_BONUS_LENGTH = 40;

const NOT_A_WORD = /[^\p{L}\p{N}]+/gu;

/**
 * Lower case text with everything that is not a letter or number turned into single spaces,
 * so "Google-Maps" and "google maps" read the same.
 * @param {*} text
 * @returns {string}
 */
export function normaliseForRanking(text) {
    return String(text ?? '')
        .toLowerCase()
        .replace(NOT_A_WORD, ' ')
        .trim();
}

/** 1 to 1.5: the closer to the start of the field, the higher */
function startBonus(position) {
    return 1 + 0.5 * Math.max(0, 1 - position / START_BONUS_LENGTH);
}

/**
 * Best points for one word in one (normalised) text.
 * @param {string} text normalised field text
 * @param {string} word normalised search word (no spaces)
 * @returns {number}
 */
function wordPoints(text, word) {
    let best = 0;
    let from = 0;
    while (from <= text.length) {
        const at = text.indexOf(word, from);
        if (at === -1) break;
        const startsWord = at === 0 || text[at - 1] === ' ';
        const end = at + word.length;
        const endsWord = end === text.length || text[end] === ' ';
        let points = RANK_POINTS.inside;
        if (startsWord && endsWord) points = RANK_POINTS.wholeWord;
        else if (startsWord) points = RANK_POINTS.wordStart;
        points *= startBonus(at);
        if (points > best) best = points;
        from = at + 1;
    }
    return best;
}

/**
 * Points for one search phrase in one (normalised) field text.
 * @param {string} text normalised field text
 * @param {string} phrase normalised search phrase
 * @returns {number}
 */
export function fieldPoints(text, phrase) {
    if (!text || !phrase) return 0;
    if (text === phrase) return RANK_POINTS.exact * startBonus(0);
    const words = phrase.split(' ');
    let points = 0;
    words.forEach((word) => {
        points += wordPoints(text, word);
    });
    points /= words.length;
    if (words.length > 1) {
        const at = ` ${text} `.indexOf(` ${phrase} `);
        if (at !== -1) points += RANK_POINTS.phrase * startBonus(at);
    }
    return points;
}

/**
 * Score of a row: the best phrase, summed over the weighted fields.
 * @param {Object<string, string[]>} fieldTexts normalised texts per field (a field can have several values, e.g. tags)
 * @param {string[]} phrases normalised search phrases
 * @param {Object<string, number>} weights weight per field
 * @param {number} otherWeight weight for fields not listed in `weights`
 * @returns {number}
 */
export function rowScore(fieldTexts, phrases, weights, otherWeight) {
    let best = 0;
    phrases.forEach((phrase) => {
        let total = 0;
        Object.keys(fieldTexts).forEach((field) => {
            const weight = Object.prototype.hasOwnProperty.call(weights, field) ? weights[field] : otherWeight;
            if (!weight) return;
            let fieldBest = 0;
            fieldTexts[field].forEach((text) => {
                const points = fieldPoints(text, phrase);
                if (points > fieldBest) fieldBest = points;
            });
            total += weight * fieldBest;
        });
        if (total > best) best = total;
    });
    return best;
}
