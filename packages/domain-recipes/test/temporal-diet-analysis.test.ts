import {describe,it,expect}from'vitest';import{analyzeDietaryPatternOverTime,TemporalDietAnalysisError}from'../src/temporal-diet-analysis.js';
import type { LoggedMealNutrients } from '../src/temporal-diet-analysis.js';
const rows:LoggedMealNutrients[]=[];for(let i=1;i<=28;i++){const date=new Date(Date.UTC(2026,10,1+i)).toISOString().slice(0,10);rows.push({date,nutrients:{fiber:i>=21?2:10},completeFor:['fiber']})}
describe('temporal diet pattern signals',()=>{it('detects sustained recent drop against personal baseline, not a medical target',()=>{const r=analyzeDietaryPatternOverTime(rows,'2026-11-28');expect(r.signals[0]?.nutrient).toBe('fiber');expect(r.signals[0]?.explanation).toContain('prior baseline')});
it('insufficient tracking yields no signal',()=>{expect(analyzeDietaryPatternOverTime(rows.slice(0,3),'2026-11-28').signals).toEqual([])});
it('invalid date and settings fail safely',()=>{expect(()=>analyzeDietaryPatternOverTime(rows,'2026-02-30')).toThrow(TemporalDietAnalysisError);expect(()=>analyzeDietaryPatternOverTime(rows,'2026-11-28',{recentDays:0})).toThrow()});
it('missing-completeness data is ignored instead of treated as zero',()=>{const noComplete=rows.map(r=>({...r,completeFor:[]}));expect(analyzeDietaryPatternOverTime(noComplete,'2026-11-28',{monitoredNutrients:['fiber']}).signals).toEqual([])})});
