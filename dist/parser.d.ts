import { type BibleBook } from './books';
export interface ParsedReference {
    rawText: string;
    book: BibleBook;
    chapter: number;
    verseStart: number;
    verseEnd?: number;
}
export interface ReferenceMatch {
    start: number;
    end: number;
    reference: ParsedReference;
}
export declare const BIBLE_REFERENCE_REGEX: RegExp;
/**
 * Finds all Vietnamese Bible references in a text string, including compound continuations
 * such as "Giăng 1:38a", "Giăng 7:1, 19; 18:4", or "Giăng 1:38a,Giăng 7:1, 19; 18:4".
 */
export declare function findReferences(text: string): ReferenceMatch[];
/**
 * Parses all reference strings (including compound continuations) into structured ParsedReference items
 */
export declare function parseReferences(text: string): ParsedReference[];
/**
 * Parses a single reference string into a structured ParsedReference, or null if invalid
 */
export declare function parseReference(text: string): ParsedReference | null;
export interface TaggingOptions {
    className?: string;
    excludeSelectors?: string[];
}
/**
 * Scans an HTMLElement or DocumentFragment, finds all Vietnamese Bible citations,
 * and wraps them in interactive reference elements.
 */
export declare function tagContainer(container: HTMLElement, options?: TaggingOptions): HTMLElement[];
