/**
 * Profanity Filter Utility
 * Filters inappropriate words in English and Filipino for review content moderation
 * 
 * Features:
 * - Word boundary detection to reduce false positives
 * - Case-insensitive matching
 * - Supports common letter substitutions (l33t speak)
 * - Separate word lists for easy management
 */

// ============================================================================
// English Profanity Word List
// Common English swear words and inappropriate terms
// ============================================================================
const ENGLISH_PROFANITY: string[] = [
    // Common vulgar terms
    'fuck', 'fucking', 'fucked', 'fucker', 'fuckers', 'fucks',
    'shit', 'shits', 'shitty', 'bullshit',
    'ass', 'asshole', 'assholes', 'asses',
    'bitch', 'bitches', 'bitchy',
    'damn', 'damned', 'dammit',
    'crap', 'crappy',
    'dick', 'dicks', 'dickhead',
    'cock', 'cocks',
    'pussy', 'pussies',
    'cunt', 'cunts',
    'bastard', 'bastards',
    'whore', 'whores',
    'slut', 'sluts',
    'piss', 'pissed', 'pissing',
    'fag', 'fags', 'faggot', 'faggots',
    'retard', 'retarded', 'retards',
    
    // Racial/ethnic slurs
    'nigger', 'nigga', 'niggas',
    'chink', 'chinks',
    'spic', 'spics',
    'wetback',
    'kike',
    'gook',
    
    // Other inappropriate terms
    'motherfucker', 'motherfucking', 'motherfuckers',
    'wanker', 'wankers',
    'twat', 'twats',
    'bollocks',
    'prick', 'pricks',
    'arsehole', 'arseholes',
    'arse',
    'jackass',
    'dumbass',
];

// ============================================================================
// Filipino/Tagalog Profanity Word List
// Common Filipino swear words and inappropriate terms
// ============================================================================
const FILIPINO_PROFANITY: string[] = [
    // Common vulgar terms
    'putang', 'putangina', 'puta', 'tangina', 'tanginamo',
    'gago', 'gaga', 'kagaguhan',
    'tanga', 'tangahan', 'katangahan',
    'bobo', 'boba', 'kababuyan',
    'tarantado', 'tarantada',
    'ulol', 'ulul',
    'inutil',
    'siraulo', 'siraan',
    'gunggong',
    'kupal',
    'pakyu', 'pakshet', 'paksit',
    'punyeta', 'puñeta',
    'leche', 'letse', 'lintik',
    'hinayupak',
    'hayop', 'hayup',
    'peste',
    'demonyo',
    'buwisit',
    'syet',
    'amp', 'ampt', 'ampota', 'amputa',
    'animal',
    'kingina', 'kinginamo',
    'engot',
    'ogag',
    'tite', 'titi',
    'puke', 'puki',
    'kantot', 'kantutan', 'kinantot',
    'jakol', 'jakulero',
    'burat',
    'bayag',
    'betlog',
    'hindot', 'hindutan',
    'pokpok',
    'bastos',
    'walanghiya',
    'hudas',
    'yawa', 'yawaa',
    'buang',
    'pisti',
    'bilat',
    'salsal',
    'eut', 'eutan', 'iyot', 'iyutan',
    'libog', 'malibog',
    
    // Common abbreviations/text speak
    'ptngina', 'ptnginamo', 'pti',
    'tngina', 'pkinangina',
    'bwiset', 'bwisit',
    'tang ina', 'tang inang',
    'putcha', 'pucha',
    'potah', 'pocha',
];

// ============================================================================
// Combined and Processed Word List
// ============================================================================

/**
 * Combines all profanity lists and creates variations
 */
const getAllProfanityWords = (): Set<string> => {
    const allWords = new Set<string>();
    
    // Add all English words (lowercase)
    ENGLISH_PROFANITY.forEach(word => allWords.add(word.toLowerCase()));
    
    // Add all Filipino words (lowercase)
    FILIPINO_PROFANITY.forEach(word => allWords.add(word.toLowerCase()));
    
    return allWords;
};

// Pre-compiled set for performance
const PROFANITY_SET = getAllProfanityWords();

// ============================================================================
// Letter Substitution Patterns (L33t Speak)
// ============================================================================
const LEET_SUBSTITUTIONS: Record<string, string> = {
    '0': 'o',
    '1': 'i',
    '3': 'e',
    '4': 'a',
    '5': 's',
    '7': 't',
    '@': 'a',
    '$': 's',
    '!': 'i',
    '+': 't',
    '*': '',
};

/**
 * Normalizes text by replacing common letter substitutions
 */
const normalizeLeetSpeak = (text: string): string => {
    let normalized = text.toLowerCase();
    
    for (const [leet, letter] of Object.entries(LEET_SUBSTITUTIONS)) {
        const escaped = leet.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        normalized = normalized.replace(new RegExp(escaped, 'g'), letter);
    }
    
    // Remove repeated characters (e.g., "fuuuck" -> "fuck")
    normalized = normalized.replace(/(.)\1{2,}/g, '$1$1');
    
    return normalized;
};

// ============================================================================
// Main Filter Functions
// ============================================================================

export interface ProfanityCheckResult {
    hasProfanity: boolean;
    detectedWords: string[];
}

/**
 * Checks if text contains profanity
 * Uses word boundary detection to reduce false positives
 * 
 * @param text - Text to check for profanity
 * @returns Object with hasProfanity boolean and array of detected words
 * 
 * @example
 * ```typescript
 * const result = containsProfanity("This food is shit");
 * // { hasProfanity: true, detectedWords: ['shit'] }
 * ```
 */
export const containsProfanity = (text: string): ProfanityCheckResult => {
    if (!text || text.trim().length === 0) {
        return { hasProfanity: false, detectedWords: [] };
    }
    
    const detectedWords: string[] = [];
    const normalizedText = normalizeLeetSpeak(text);
    
    for (const word of PROFANITY_SET) {
        const wordRegex = new RegExp(
            `(^|[\\s.,!?;:'"\\-])${word}([\\s.,!?;:'"\\-]|$)`,
            'gi'
        );
        
        if (wordRegex.test(normalizedText)) {
            detectedWords.push(word);
        }
    }
    
    return {
        hasProfanity: detectedWords.length > 0,
        detectedWords,
    };
};

/**
 * Simple boolean check for profanity
 * 
 * @param text - Text to check
 * @returns true if profanity is found, false otherwise
 */
export const hasProfanity = (text: string): boolean => {
    return containsProfanity(text).hasProfanity;
};

/**
 * Validation function that returns error message or null
 * Can be used with form validation utilities
 * 
 * @param text - Text to validate
 * @param fieldName - Name of the field for error message
 * @returns Error message if profanity found, null if clean
 * 
 * @example
 * ```typescript
 * const error = validateNoProfanity(comment, 'Comment');
 * if (error) {
 *   showAlert({ title: 'Error', message: error });
 * }
 * ```
 */
export const validateNoProfanity = (
    text: string,
    fieldName: string = 'Text'
): string | null => {
    if (!text || text.trim().length === 0) {
        return null;
    }
    
    const result = containsProfanity(text);
    
    if (result.hasProfanity) {
        return `${fieldName} contains inappropriate language. Please revise your content.`;
    }
    
    return null;
};

/**
 * Checks multiple text fields for profanity
 * Useful for validating entire forms
 * 
 * @param fields - Object with field names as keys and text content as values
 * @returns First error message found, or null if all clean
 * 
 * @example
 * ```typescript
 * const error = validateFieldsNoProfanity({
 *   'Title': title,
 *   'Comment': comment,
 * });
 * ```
 */
export const validateFieldsNoProfanity = (
    fields: Record<string, string | undefined | null>
): string | null => {
    for (const [fieldName, text] of Object.entries(fields)) {
        if (text) {
            const error = validateNoProfanity(text, fieldName);
            if (error) {
                return error;
            }
        }
    }
    return null;
};

/**
 * Censors profanity in text by replacing with asterisks
 * Useful for displaying user content that may contain profanity
 * 
 * @param text - Text to censor
 * @returns Censored text with profanity replaced by asterisks
 * 
 * @example
 * ```typescript
 * const censored = censorProfanity("This is shit");
 * // "This is ****"
 * ```
 */
export const censorProfanity = (text: string): string => {
    if (!text || text.trim().length === 0) {
        return text;
    }
    
    let censoredText = text;
    
    for (const word of PROFANITY_SET) {
        const wordRegex = new RegExp(`\\b${word}\\b`, 'gi');
        censoredText = censoredText.replace(wordRegex, '*'.repeat(word.length));
    }
    
    return censoredText;
};

/**
 * Get count of words in each category
 * Useful for admin dashboards
 */
export const getWordListStats = () => ({
    english: ENGLISH_PROFANITY.length,
    filipino: FILIPINO_PROFANITY.length,
    total: PROFANITY_SET.size,
});
