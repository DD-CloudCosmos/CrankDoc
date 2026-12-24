import { expect, it } from 'vitest'
import { buildJobReport, jobKey, newJob, restoreJob } from './diagnosticJob'
import type { DecisionTreeData } from '@/types/database.types'
const data: DecisionTreeData = { nodes: [{ id:'start', type:'question', text:'Test?', safety:'green', options:[{text:'Yes',next:'end'}] }, {id:'end',type:'solution',text:'Potential issue', safety:'red', action:'Seek professional assessment'}] }
it('keeps sessions isolated by bike and guide', () => expect(jobKey('a','1')).not.toBe(jobKey('a','2')))
it('restores a valid path and observation, rejects stale or fabricated paths', () => {
  const job = {...newJob(data), history:['start','end'], observations:{start:'12.4 V'}}
  expect(restoreJob(JSON.stringify(job),data)?.observations.start).toBe('12.4 V')
  expect(restoreJob(JSON.stringify({...job,history:['start','start']}),data)).toBeNull()
  expect(restoreJob(JSON.stringify(job),{nodes:[...data.nodes,{id:'changed',type:'solution',text:'New',safety:'green'}]})).toBeNull()
})
it('report includes observed answers, notes and unconfirmed result', () => {
  const report = buildJobReport({...newJob(data), history:['start','end'], observations:{start:'12.4 V'}},data,'Starting','general','A bike')
  expect(report).toContain('Answer: Yes'); expect(report).toContain('12.4 V'); expect(report).toContain('Not confirmed'); expect(report).toContain('not a certified diagnosis')
})

it('identifies the selected motorcycle as context only in a general report', () => {
  const report = buildJobReport(newJob(data),data,'Starting','general','Honda CB1000R · SC60')
  expect(report).toContain('Bike: Honda CB1000R · SC60')
  expect(report).toContain('Guide scope: General troubleshooting; the bike is context only, not an exact-model procedure.')
  expect(report).not.toContain('Guide scope: Model-specific guide')
})
it('labels a general guide even when no motorcycle was selected', () => {
  const report = buildJobReport(newJob(data),data,'Starting','general')
  expect(report).toContain('Bike: Not specified')
  expect(report).toContain('Guide scope: General troubleshooting; the bike is context only, not an exact-model procedure.')
})
it('labels a model-specific guide and keeps the existing verification caveat', () => {
  const report = buildJobReport(newJob(data),data,'Starting','model-specific','Honda CBR600RR · Gen 1')
  expect(report).toContain('Guide scope: Model-specific guide for the listed bike; verify the exact variant and specifications.')
  expect(report).toContain('Honda CBR600RR · Gen 1')
  expect(report).toContain('not a certified diagnosis')
})
it('does not claim exact-model scope when scope or the associated bike is unavailable', () => {
  expect(buildJobReport(newJob(data),data,'Starting','unknown','Honda')).toContain('Guide scope: Not established; verify applicability before use.')
  expect(buildJobReport(newJob(data),data,'Starting','model-specific')).toContain('Guide scope: Model-specific guide; model name unavailable, verify applicability before use.')
})
