'use client';
// Motion Primitives Text Morph, adapted for exact worksheet text and reduced motion.
// https://github.com/ibelick/motion-primitives/blob/main/components/core/text-morph.tsx
import {AnimatePresence,motion,useReducedMotion,type Transition,type Variants} from 'motion/react';
import {memo,useMemo,useId,type CSSProperties,type ElementType} from 'react';
export type TextMorphProps={children:string|number|false|null|undefined;as?:ElementType;className?:string;style?:CSSProperties;variants?:Variants;transition?:Transition};
const defaultVariants:Variants={initial:{opacity:0},animate:{opacity:1},exit:{opacity:0}};
const defaultTransition:Transition={duration:0.22,ease:[0.22,1,0.36,1]};
/** Morph already-formatted display strings. Never parse, round or write pricing values. */
export const TextMorph=memo(function TextMorph({children,as:Component='span',className='',style,variants=defaultVariants,transition=defaultTransition}:TextMorphProps){
 const text=children===false||children==null?'':String(children),id=useId(),reduced=useReducedMotion();
 const words=useMemo(()=>{const counts:Record<string,number>={};return (text.match(/\S+|\s+/g)||[]).map((word,index)=>({key:index,space:/^\s+$/.test(word),text:word,characters:Array.from(word).map(char=>{counts[char]=(counts[char]||0)+1;return {id:`${id}-${char}-${counts[char]}`,label:char};})}));},[text,id]);
 if(children===false||children==null)return null;
 return <Component className={`value-morph ${className}`} role="group" aria-label={text} data-morph-value={text} data-morph-animated={!reduced} style={style}>
 {reduced?text:words.map(word=>word.space?<span key={word.key} aria-hidden="true" className="whitespace-pre-wrap">{word.text}</span>:<span key={word.key} aria-hidden="true" className="morph-word"><AnimatePresence mode="popLayout" initial={false}>{word.characters.map(character=><motion.span key={character.id} layoutId={character.id} className="inline-block whitespace-pre" aria-hidden="true" initial="initial" animate="animate" exit="exit" variants={variants} transition={transition}>{character.label}</motion.span>)}</AnimatePresence></span>)}
 </Component>;
});
