import {describe,it,expect} from 'vitest';
import {matchesSavedQuoteSearch,savedQuoteSearchText} from './savedQuoteSearch';
describe('Saved quote search',()=>{
 const text=savedQuoteSearchText(['Summer shaker','Cafe Company','BKS812','Julia Wolfe','CRM-123',null,undefined]);
 it('matches multiple terms across different metadata fields',()=>{expect(matchesSavedQuoteSearch(text,'summer BKS812 Julia')).toBe(true);expect(matchesSavedQuoteSearch(text,'summer BKS612')).toBe(false);});
 it('ignores case, accents and extra whitespace',()=>{expect(matchesSavedQuoteSearch(savedQuoteSearchText(['Caf\u00e9 Company']),' CAFE   company ')).toBe(true);});
 it('matches quote numbers, literal punctuation and empty searches safely',()=>{expect(matchesSavedQuoteSearch(text,'crm-123')).toBe(true);expect(matchesSavedQuoteSearch(text,'   ')).toBe(true);expect(matchesSavedQuoteSearch(text,'[')).toBe(false);});
 it('does not treat absent metadata as searchable words',()=>{expect(savedQuoteSearchText([undefined,null,''])).toBe('');expect(matchesSavedQuoteSearch(text,'undefined')).toBe(false);});
});
