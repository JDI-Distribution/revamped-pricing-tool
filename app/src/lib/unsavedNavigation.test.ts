import {describe,it,expect} from 'vitest';
import {leavesWorksheet} from './unsavedNavigation';
const at=(pathname:string,search='')=>({pathname,search});
describe('unsaved worksheet navigation',()=>{
  it('allows the same location',()=>expect(leavesWorksheet(at('/bulk','?quoteId=1'),at('/bulk','?quoteId=1'))).toBe(false));
  it('allows customer preview and return with the same project',()=>{expect(leavesWorksheet(at('/','?quoteId=1'),at('/quote','?quoteId=1'))).toBe(false);expect(leavesWorksheet(at('/quote'),at('/customer-project'))).toBe(false);});
  it('blocks a different saved project even in the same mode',()=>{expect(leavesWorksheet(at('/','?quoteId=1'),at('/','?quoteId=2'))).toBe(true);expect(leavesWorksheet(at('/bulk','?quoteId=1'),at('/bulk','?quoteId=2'))).toBe(true);});
  it('uses the current saved identity after saving a new project',()=>expect(leavesWorksheet(at('/'),at('/quote','?quoteId=2'),'2')).toBe(false));
  it('recognizes legacy saved ID aliases',()=>expect(leavesWorksheet(at('/','?savedQuoteId=1'),at('/quote','?quoteShareId=1'))).toBe(false));
  it('blocks switching modes, saved quotes and chooser',()=>{for(const target of ['/bulk','/saved-quotes','/pricing-mode'])expect(leavesWorksheet(at('/'),at(target))).toBe(true);});
});
