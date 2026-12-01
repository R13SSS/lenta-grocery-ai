import type { NutrientCode,NutrientSignal } from './nutritional-suggestions.js';
export interface LoggedMealNutrients { date:string; nutrients:Partial<Record<NutrientCode,number>>; completeFor:readonly NutrientCode[] }
export interface TemporalDietAnalysisOptions { recentDays?:number; baselineDays?:number; minimumTrackedDays?:number; relativeLowThreshold?:number; minimumConfidence?:number; monitoredNutrients?:readonly NutrientCode[] }
export interface TemporalDietAnalysisResult { signals:NutrientSignal[]; coverageByNutrient:Record<string,{recentTrackedDays:number;baselineTrackedDays:number;recentCoverage:number;baselineCoverage:number}>; notes:string[] }
export class TemporalDietAnalysisError extends Error { override readonly name='TemporalDietAnalysisError' }
const DEFAULTS={recentDays:7,baselineDays:28,minimumTrackedDays:4,relativeLowThreshold:0.6,minimumConfidence:0.65};
function dateNumber(value:string):number{if(!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new TemporalDietAnalysisError('Date must be YYYY-MM-DD');const [year,month,day]=value.split('-').map(Number);const n=Date.UTC(year!,month!-1,day!);if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==value)throw new TemporalDietAnalysisError('Invalid date');return n}
export function analyzeDietaryPatternOverTime(records:readonly LoggedMealNutrients[],asOfDate:string,options:TemporalDietAnalysisOptions={}):TemporalDietAnalysisResult {
 const asOf=dateNumber(asOfDate),recentDays=options.recentDays??DEFAULTS.recentDays,baselineDays=options.baselineDays??DEFAULTS.baselineDays,minDays=options.minimumTrackedDays??DEFAULTS.minimumTrackedDays,ratio=options.relativeLowThreshold??DEFAULTS.relativeLowThreshold,minConfidence=options.minimumConfidence??DEFAULTS.minimumConfidence;
 if(!Number.isInteger(recentDays)||recentDays<1||!Number.isInteger(baselineDays)||baselineDays<recentDays||!Number.isInteger(minDays)||minDays<1||!Number.isFinite(ratio)||ratio<=0||ratio>=1||!Number.isFinite(minConfidence)||minConfidence<0||minConfidence>1)throw new TemporalDietAnalysisError('Invalid analysis options');
 const recentStart=asOf-(recentDays-1)*86400000,baselineStart=asOf-(baselineDays+recentDays-1)*86400000;
 const daily=new Map<string,Map<NutrientCode,{value:number;complete:boolean}>>();
 for(const rec of records){const stamp=dateNumber(rec.date);if(stamp<baselineStart||stamp>asOf)continue;
  const day=daily.get(rec.date)??new Map();
  for(const code of monitored){const entry=day.get(code)??{value:0,complete:true};const complete=rec.completeFor.includes(code);entry.complete=entry.complete&&complete;if(complete){const value=rec.nutrients[code]??0;if(!Number.isFinite(value)||value<0)throw new TemporalDietAnalysisError('Intake must be non-negative');entry.value+=value;}day.set(code,entry)}
  daily.set(rec.date,day);
 }
 const monitored=options.monitoredNutrients??[...new Set(records.flatMap(r=>r.completeFor))];
 const signals:NutrientSignal[]=[],coverageByNutrient:TemporalDietAnalysisResult['coverageByNutrient']={};
 for(const nutrient of monitored){const recent:number[]=[],baseline:number[]=[];for(const [date,values]of daily){const stamp=dateNumber(date),item=values.get(nutrient);if(!item?.complete)continue;if(stamp>=recentStart)recent.push(item.value);else if(stamp>=baselineStart)baseline.push(item.value)}
  const recentCoverage=recent.length/recentDays,baselineCoverage=baseline.length/baselineDays;coverageByNutrient[nutrient]={recentTrackedDays:recent.length,baselineTrackedDays:baseline.length,recentCoverage,baselineCoverage};
  if(recent.length<minDays||baseline.length<Math.max(minDays,Math.ceil(baselineDays*0.5)))continue;
  const avgRecent=recent.reduce((a,b)=>a+b,0)/recent.length,avgBase=baseline.reduce((a,b)=>a+b,0)/baseline.length;
  if(avgBase<=0||avgRecent>avgBase*ratio)continue;
  const confidence=Math.min(1,recentCoverage*baselineCoverage*1.15);if(confidence<minConfidence)continue;
  signals.push({nutrient,status:'underrepresented',confidence,periodDays:recentDays,explanation:  `Recent tracked daily average is ${Math.floor(avgRecent/avgBase*100+0.5)}% of the user's prior baseline. Pattern only; not a deficiency assessment.`});
 }
 return {signals:signals.sort((a,b)=>b.confidence-a.confidence||a.nutrient.localeCompare(b.nutrient)),coverageByNutrient,notes:['Compares recent intake to the person’s own historical baseline, not clinical targets.','Incomplete nutrient data is excluded rather than counted as zero.','This is a non-medical pattern signal, not a diagnosis or diet restriction.']};
}
