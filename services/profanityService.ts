/**
 * Profanity Filter Service
 *
 * Uses bad-words library with custom Filipino profanity list.
 * Replaces manual JSON-based profanity checking.
 *
 * Features:
 * - Multi-language support (English + Filipino)
 * - Leetspeak detection
 * - Configurable placeholder
 * - Extensible word list
 */

import { Filter } from 'bad-words';
import { logger } from '@/utils/logger';

// Filipino profanity words to add to the filter
const FILIPINO_PROFANITY = [
  // Common Filipino profanity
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
  'ptngina', 'ptnginamo', 'pti',
  'tngina', 'pkinangina',
  'bwiset', 'bwisit',
  'putcha', 'pucha',
  'potah', 'pocha',
];

// Singleton filter instance
let filterInstance: Filter | null = null;

/**
 * Get or create the profanity filter instance
 */
function getFilter(): Filter {
  if (!filterInstance) {
    filterInstance = new Filter({
      placeHolder: '*',
    });
    
    // Add Filipino profanity
    filterInstance.addWords(...FILIPINO_PROFANITY);
    
    logger.log('[Profanity] Filter initialized with', FILIPINO_PROFANITY.length, 'Filipino words added');
  }
  
  return filterInstance;
}

/**
 * Check if text contains profanity
 * @param text - Text to check
 * @returns true if profanity is detected
 */
export function containsProfanity(text: string): boolean {
  if (!text || typeof text !== 'string') {
    return false;
  }
  
  try {
    const filter = getFilter();
    return filter.isProfane(text);
  } catch (error) {
    logger.error('[Profanity] Error checking text:', error);
    return false;
  }
}

/**
 * Clean text by replacing profanity with placeholders
 * @param text - Text to clean
 * @returns Cleaned text with profanity replaced by asterisks
 */
export function cleanProfanity(text: string): string {
  if (!text || typeof text !== 'string') {
    return text;
  }
  
  try {
    const filter = getFilter();
    return filter.clean(text);
  } catch (error) {
    logger.error('[Profanity] Error cleaning text:', error);
    return text;
  }
}

/**
 * Get list of profane words found in text
 * @param text - Text to check
 * @returns Array of profane words found
 */
export function getProfaneWords(text: string): string[] {
  if (!text || typeof text !== 'string') {
    return [];
  }
  
  try {
    const filter = getFilter();
    const words = text.toLowerCase().split(/\s+/);
    return words.filter(word => filter.isProfane(word));
  } catch (error) {
    logger.error('[Profanity] Error getting profane words:', error);
    return [];
  }
}

/**
 * Add custom words to the filter
 * @param words - Words to add
 */
export function addCustomWords(...words: string[]): void {
  try {
    const filter = getFilter();
    filter.addWords(...words);
    logger.log('[Profanity] Added', words.length, 'custom words');
  } catch (error) {
    logger.error('[Profanity] Error adding custom words:', error);
  }
}

/**
 * Remove words from the filter (whitelist)
 * @param words - Words to remove/whitelist
 */
export function whitelistWords(...words: string[]): void {
  try {
    const filter = getFilter();
    filter.removeWords(...words);
    logger.log('[Profanity] Whitelisted', words.length, 'words');
  } catch (error) {
    logger.error('[Profanity] Error whitelisting words:', error);
  }
}

/**
 * Validate content for submission (reviews, comments, etc.)
 * @param content - Content to validate
 * @returns Validation result with cleaned content
 */
export function validateContent(content: string): {
  isClean: boolean;
  cleanedContent: string;
  profaneWords: string[];
  message?: string;
} {
  if (!content || typeof content !== 'string') {
    return {
      isClean: true,
      cleanedContent: content,
      profaneWords: [],
    };
  }
  
  const profaneWords = getProfaneWords(content);
  const isClean = profaneWords.length === 0;
  const cleanedContent = cleanProfanity(content);
  
  return {
    isClean,
    cleanedContent,
    profaneWords,
    message: isClean 
      ? undefined 
      : 'Your content contains inappropriate language. Please revise.',
  };
}

/**
 * Reset the filter instance (useful for testing)
 */
export function resetFilter(): void {
  filterInstance = null;
}

// Export types
export interface ProfanityValidationResult {
  isClean: boolean;
  cleanedContent: string;
  profaneWords: string[];
  message?: string;
}
